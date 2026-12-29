import * as THREE from 'three';
import { artText, CHEAT, ENEMIES, moveText, type SlotArt, POWER, REALM, REALMS, SKILLS, TOWER } from '../core/balance';
import { EventBus } from '../core/EventBus';
import { clamp, damp, wrapAngle } from '../core/math';
import type { AreaId, EnemyKind, SkillId, UpgradeId } from '../core/types';
import { CombatSystem } from '../combat/CombatSystem';
import { Projectiles } from '../combat/Projectiles';
import { SkillSystem } from '../combat/SkillSystem';
import { AudioSynth, type Sfx } from '../engine/AudioSynth';
import { CameraRig, type Ride } from '../engine/CameraRig';
import { GameEngine } from '../engine/GameEngine';
import { PATHS, TALENTS, type TalentId } from '../core/build';
import type { Setup } from '../ui/AvatarPanel';
import { goFullscreen, keyName, TOUCH } from '../engine/device';
import { showFps } from '../ui/fpsMeter';
import { InputManager } from '../engine/InputManager';
import { REACH, newProgress, parseProgress, type Progress, type Settings } from '../engine/SaveStore';
import { defaultAvatar, type Avatar } from '../entities/Avatar';
import { modelsSettled } from '../entities/CharacterModels';
import { READY_MADE } from '../entities/rigStyles';
import { createEnemy, type Enemy } from '../entities/EnemyFactory';
import { Player } from '../entities/Player';
import { SpiritStones } from '../entities/SpiritStones';
import { SpellFx } from '../fx/SpellFx';
import { SwordDrops } from '../fx/SwordDrops';
import { U } from '../engine/materials';
import { JADE, VfxSystem } from '../fx/VfxSystem';
import { UIManager } from '../ui/UIManager';
import type { Encounter } from '../world/Area';
import type { CollisionWorld } from '../world/Collision';
import { WorldBuilder } from '../world/WorldBuilder';
import { rootName } from '../core/build';
import { act, DAOS, learnGifts, type Act, type Hero } from '../core/hero';
import { phaseName } from '../core/level';
import { span } from '../ui/HeroTabs';
import { GEMS, itemName, MATS, PILLS, TIERS, type MatId } from '../core/items';
import { caveDoor, caveFoe, siteOf, CAVES, GRIT, gritText, isCave, nextStory, storyGrade, topGrade, type CaveMeta } from '../core/cave';
import { npcNamed } from '../core/npcs';
import { markOf } from '../ui/FolkPanel';
import { Folk } from './Folk';
import { MAIN, stagesOf, stageLock, stageName, stageNo, type StageId } from '../ui/AtlasPanel';
import { LANDS, type LandId, type WarView } from '../core/war';
import { DUEL, RAID, RAID_LATE, raidOpen, type Boss, type Verdict } from '../core/rank';
import type { Link } from '../net/link';
import { lastTrip, type CaveTrip } from '../ui/CavePanel';
import type { HomeArea } from '../world/areas/Homestead';
import { CAVE_LOOKS } from '../world/caveLooks';
import { Cave } from './Cave';
import { Estate } from './Estate';
import { ALONE } from './Mirror';
import { Ledger, type Home } from '../net/realm';
import { friends } from '../ui/HomePanel';
import type { SocialPort } from '../ui/SocialPanel';
import { pkReady } from '../net/link';
import { shootMap } from '../world/mapShot';
import { siteAt, siteFrame, SITES, isMain, type SiteId } from '../core/sites';
import type { MapMark, MapView } from '../ui/MapPanel';
import { SPRING_AT, VEIN_AT } from '../world/areas/Homestead';
import { AutoPilot, PILOT } from './AutoPilot';
import { Backstage } from '../engine/backstage';
import type { GameContext, GameEvents } from './context';
import { Encounters } from './Encounters';
import { forCave, packCard, TOWN } from '../net/town';
import { staying } from '../ui/DuelPanel';
import { Town, type Soul } from './Town';
import { startFloor, TOWER_KINDS, towerOpen, boonOffer, BOONS, type BoonId } from '../core/tower';
import { Tower } from './Tower';
import { Duel, DUEL_AREA, duelProgress, type Bout } from './Duel';
import { BOUT, RULE, ruleOfRoom, ruleText, type Phase, type Rule } from '../core/bout';
import { HEROES } from '../core/heroes';
import { fighterAvatar, readFighter } from '../entities/fighter';
import { PK } from '../net/wire';

/** Trình duyệt chặn bộ nhớ thì vẫn chơi được, chỉ là không lưu. */
const LOCAL = ((): Storage | null => { try { return window.localStorage; } catch { return null; } })();
export type GameState = 'loading' | 'title' | 'avatar' | 'playing' | 'paused' | 'cultivate' | 'talk' | 'boon' | 'spoils' | 'dead' | 'ending' | 'victory';
const clock = (s: number): string => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const AREA_NAMES: Record<AreaId, string> = { bamboo: 'Rừng Trúc Thanh Phong', temple: 'Cổ Tự Hoang Phế', huashan: 'Đỉnh Hoa Sơn', wild: 'Hành Trình Mới' };
/** Điện thoại đang cầm dọc. Máy tính bảng cầm dọc vẫn đủ chỗ nên không tính. Phải khớp với media query của .turn. */
const UPRIGHT = TOUCH ? window.matchMedia('(orientation: portrait) and (max-width: 600px)') : null;
const K = (k: string): string => `<kbd>${keyName(k)}</kbd>`;

/** Điều phối: máy trạng thái, vòng đời khu vực, lock-on, tiến trình và nối sự kiện sang UI/âm thanh. */
export class Game implements GameContext {
  readonly events = new EventBus<GameEvents>();
  readonly engine: GameEngine;
  readonly input: InputManager;
  readonly audio = new AudioSynth();
  readonly cam: CameraRig;
  readonly world: WorldBuilder;
  readonly vfx: VfxSystem;
  readonly swordDrops: SwordDrops;
  readonly spells: SpellFx;
  readonly combat: CombatSystem;
  readonly skills: SkillSystem;
  readonly projectiles: Projectiles;
  readonly stones: SpiritStones;
  readonly player: Player;
  readonly enemies: Enemy[] = [];
  lockTarget: Enemy | null = null;
  duel: Duel | null = null;
  town: Town | null = null;
  /** Khu của Tiên Thành sẽ quay lại sau trận tỷ thí hẹn trong thành. */
  private backTo = '';
  tower: Tower | null = null;
  /** Linh Thạch lúc bắt đầu lượt vượt tháp, để báo thu hoạch. */
  private towerPurse = 0;
  private rankT = 0;
  state: GameState = 'loading';
  readonly ui: UIManager;
  readonly encounters: Encounters;
  private progress: Progress = newProgress();
  private settings: Settings;
  private titleAngle = 0.9;
  private readonly avatarView = { yaw: 0, close: true, hero: false, k: 1, side: 1 };
  private avatarNew = true;
  private pendingAvatar: { a: Avatar; faceOnly: boolean } | null = null;
  private timer = 0;
  private freeLook = false;
  private lockLostAt = -1e9;
  private readonly hinted = new Set<string>();
  private readonly camLock = { pos: new THREE.Vector3(), height: 1.8 };

  constructor(gameEl: HTMLElement, uiEl: HTMLElement) {
    this.engine = new GameEngine(gameEl);
    this.engine.beforeWarm = modelsSettled;
    this.input = new InputManager(this.engine.renderer.domElement);
    this.cam = new CameraRig(this.engine.camera);
    this.settings = this.input.loadSettings();
    this.world = new WorldBuilder(this.engine);
    this.world.load('title');
    this.vfx = new VfxSystem(this.engine.scene, this.engine.points[this.engine.points.length - 1]);
    this.swordDrops = new SwordDrops(this.engine.scene, 12);
    this.spells = new SpellFx(this.engine.scene, (x, z) => this.collision.heightAt(x, z));
    this.vfx.ground = (x, z) => this.collision.heightAt(x, z);
    this.combat = new CombatSystem(this);
    this.skills = new SkillSystem(this);
    this.projectiles = new Projectiles(this);
    this.player = new Player(this);
    this.stones = new SpiritStones(this);
    this.encounters = new Encounters(this);
    this.ui = new UIManager(uiEl, {
      start: () => { goFullscreen(); void this.openAvatar(true); }, editAvatar: () => void this.openAvatar(false),
      avatar: { change: (a, faceOnly) => this.previewAvatar(a, faceOnly), done: (a, s) => this.finishAvatar(a, s), cancel: () => void this.closeAvatar(), view: (v) => { this.avatarView.yaw += v.yaw ?? 0; if (v.hero !== undefined) this.avatarView.hero = v.hero; if (v.close !== undefined) this.avatarView.close = v.close; } },
      continueGame: () => { if (this.state === 'title') this.carryOn(this.input.loadProgress() ?? newProgress()); }, stage: (id) => void this.stage(id),
      errand: (a) => { const r = this.player.do(a); if (!r.ok) { this.audio.play('deny'); return r.why ?? 'Chưa được'; } this.audio.play(a.t === 'claim' ? 'breakthrough' : 'ui', 0.7); if (a.t === 'claim') this.ui.notice(`${r.quest}: tu vi +${r.tu}${r.stones ? `, ${r.stones} Linh Thạch` : ''}`, 'gold'); this.save(); return null; },
      talk: (on) => { if (on) this.talk(); else if (this.state === 'talk') { this.input.requestLock(); this.play(); } },
      elderCard: (n) => { const s = n.place === 'town' ? [...(this.town?.souls.values() ?? [])].find((q) => q.name === n.name) : undefined; return s ? () => this.ui.town.openCard(s) : null; },
      newJourney: () => { if (this.state === 'victory') this.begin({ ...this.snapshot(), area: 'bamboo', cleared: [], finished: false, ...this.looped() }); },
      tower: () => { if (this.state === 'title') { const p = this.input.loadProgress(); if (p && towerOpen(p)) void this.enterTower(p); } else if (this.state === 'victory') void this.enterTower(this.snapshot()); },
      mapClose: () => this.closeMap(), walkTo: (x, z, t) => this.walkTo(x, z, t), travel: (id) => void this.toTitle().then(() => this.stage(id)),
      resume: () => this.resume(), toTitle: () => void this.toTitle(), respawn: () => void this.respawn(),
      closeCultivate: () => this.closeCultivate(), buy: (id) => this.buy(id), learn: (id) => this.learn(id), act: (a) => this.act(a), cave: (t, name) => this.openCave(t, name), visit: (who) => this.openHome(who), homeId: () => (this.ledger.on ? this.ledger.id : ''), caveAgain: () => { if (this.state === 'spoils') this.cave?.again(); }, home: () => (this.canGoHome ? () => void this.goHome('') : null), breakthrough: () => this.breakthrough(), talent: (id) => this.talent(id), pill: () => { if (this.player.buyPill()) { this.audio.play('upgrade'); this.ui.renderCultivate(this.player); this.save(); } },
      touch: { press: (a) => this.input.active && this.input.press(a), setStick: (f, r, s) => this.input.setStick(f, r, s), setTouch: (h, on) => this.input.setTouch(h, on), addLook: (x, y) => this.input.addLook(x, y), glide: (x, y) => this.input.glide(x, y), zoomBy: (v) => this.input.zoomBy(v), ui: (a) => this.input.onUiAction(a) },
      cheat: (code) => this.cheat(code), duel: (room, name, law) => this.openDuel(room, name, null, law), mainHero: () => (this.input.loadProgress() ?? newProgress()).avatar.hero, fighterPicked: () => this.fighterPicked(), town: (room, name) => this.openTown(room, name),
      people: {
        say: async (t) => (this.town ? this.town.say(t) : null), invite: (s, cave, law) => this.town?.invite(s, cave, law), visit: (who) => void this.goHome(who), notice: (t, tone) => this.ui.notice(t, tone),
        answer: (s, yes, room) => { this.town?.answer(s, yes, room); if (yes) void (forCave(room) ? this.toCave(room, false) : this.toArena(room)); },
        mark: (name) => { const n = npcNamed(name); return n && this.player ? markOf(this.player.hero(), n.id, this.player.clock()) : ''; },
        me: () => (this.ledger.on ? this.player.hero() : null), ask: async (who, k) => { const r = await this.ledger.social({ op: 'ask', k, who }); return typeof r === 'string' ? r : null; },
        report: async (s, why) => (this.town ? this.town.link.report(s.uid, why, s.name, this.ui.town.said(s)) : false),
        opened: () => this.talk(), closed: () => { if (this.state === 'talk') { this.input.requestLock(); this.play(); } },
      },
      settings: (s) => this.applySettings(s), click: () => { this.audio.unlock(); this.audio.play('ui'); },
    }, this.settings);
    this.applySettings(this.settings);
    this.wireEvents();
    this.keepBooks();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.ledger.keep(); void this.ledger.flush(); } });
    window.addEventListener('pagehide', () => this.ledger.keep());
    for (const k of ['pointerdown', 'touchend'] as const) window.addEventListener(k, () => this.audio.unlock());
    UPRIGHT?.addEventListener('change', () => this.turned());
    // Có cuộc gọi hay chuyển ứng dụng thì tự tạm dừng
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.leave(); if (!document.hidden && this.backstage.running) { this.backstage.stop(); this.spells.forms.clear(); this.audio.duck(false); void this.keepLit(); } if (this.duel || this.town || this.party) this.watchHidden(); if (document.hidden) this.cave?.yield(); });
    window.addEventListener('keydown', () => this.audio.unlock());
  }
  cave: Cave | null = null;
  estate: Estate | null = null;
  get cycle(): number { return this.cave ? this.cave.power : this.tower ? this.tower.power : this.progress.cycle; }
  private get boss(): Enemy | null { return this.tower ? this.tower.boss : this.encounters.boss; }
  get collision(): CollisionWorld { return this.world.area.collision; }

  async boot(): Promise<void> {
    this.ui.setFade(true, 'Đang mài kiếm...');
    this.engine.start({ fixed: (dt) => this.fixed(dt), frame: (dt, a) => this.frame(dt, a), breakFreeze: () => this.state === 'playing' && this.player.alive && (this.input.peek('jump') || this.input.peek('dodge') || this.input.peek('guard')) });
    await Promise.all([document.fonts.ready, this.warmUp()]);
    this.enterTitle();
    if (new URLSearchParams(location.search).has('fps')) showFps(this.engine);
  }
  /** Dựng tạm một lần các hiệu ứng để shader được compile trước khi vào trận. */
  private async warmUp(): Promise<void> {
    // Thiếu bộ hiệu ứng này game vẫn chơi được nên không để nó chặn cửa vào
    await this.spells.shows.load().catch((e: unknown) => console.warn('Không tải được hiệu ứng', e));
    this.vfx.ghost(this.player.rig, JADE, 0.01);
    await this.engine.warmUp();
  }

  // ───────────── Vòng đời ─────────────
  private enterTitle(): void {
    this.started = false;
    this.state = 'title';
    this.player.rig.setVisible(false);
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.releaseLock();
    this.audio.duck(false);
    this.audio.setMode('title');
    this.audio.setWind(1);
    const save = this.input.loadProgress();
    this.ui.showTitle(save, save ? AREA_NAMES[save.area] : '');
    this.ui.setFade(false);
  }
  private async toTitle(why = ''): Promise<void> {
    this.setAuto(false);
    if (this.state === 'loading' || this.state === 'title') return;
    const inTown = this.town !== null && !this.estate, fromCave = this.cave !== null, ranked = !!this.duel?.bout || !!this.cave?.def.raid || !!this.cave?.def.war;
    this.state = 'loading';
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch();
    await this.fadeOut();
    this.clearArea(); // nhặt nốt Linh Thạch còn trên đất rồi mới lưu
    if (this.town) this.quitTown();
    if (this.cave) this.quitCave();
    if (this.duel) { const d = this.duel; d.forfeit(); void d.stop(); this.ui.ranks(null); this.ui.dial.show(null); this.engine.steady = false; }
    this.save();
    // Từ đây tới lúc hiện màn chính, sổ tu sĩ không được đọc nhầm người vừa lên võ đài thành nhân vật chính
    if (this.duel) this.started = false;
    this.duel = null;
    this.tower = null;
    this.player.boons = [];
    this.ui.hideScreens();
    this.world.load('title');
    await this.engine.warmUp();
    this.enterTitle();
    const back = this.backTo, p = this.input.loadProgress();
    this.backTo = '';
    if (back && p && !why) { const err = await this.openTown(back, p.name || this.townName); if (err) this.ui.openTown(err); return; }
    if (why) { if (ranked) this.ui.rank.open(fromCave ? 'boss' : 'arena', why); else if (fromCave && p) this.ui.openCave(p, why); else if (inTown) this.ui.openTown(why); else this.ui.openDuel(why); }
  }
  // ───────────── Tỷ thí qua mạng ─────────────
  /** Vào võ đài. Bản lưu chỉ được đọc, không ghi trong suốt trận. Trả về câu báo lỗi nếu không vào được. */
  private async openDuel(room: string, name: string, bout: Bout | null = null, law: Rule = RULE): Promise<string | null> {
    if (this.state !== 'title') return null;
    this.state = 'loading';
    const p = duelProgress(this.input.loadProgress(), name);
    p.avatar = fighterAvatar(p.avatar, readFighter());
    let duel: Duel;
    try {
      const { Link } = await import('../net/link'), link = await Link.join(room, name, JSON.stringify(p.avatar));
      await this.fadeOut('Võ Đài Hoa Sơn');
      this.progress = p;
      this.player.loadFrom(p); this.started = true;
      duel = this.duel = new Duel(this, link, name, bout, p.avatar, law);
    } catch (e) {
      this.state = 'title'; this.started = false;
      if (e instanceof Error && e.name === 'LinkError') return e.message;
      console.warn('Không vào được võ đài', e);
      return 'Không nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    }
    // Rớt mạng ngay trong lúc đang tải thì đợi tải xong mới quay ra được
    let lost = false;
    duel.onLost = () => { lost = true; void this.toTitle('Mất kết nối với võ đài'); };
    this.engine.steady = true;
    this.clearArea();
    this.ui.hideScreens();
    this.world.load(DUEL_AREA);
    this.player.rig.setVisible(true);
    this.encounters.setup([], new Set());
    this.vfx.prepareGhosts(this.player.rig);
    duel.start();
    duel.onVerdict = (v) => this.boutEnded(duel, v);
    duel.onPhase = (now, was) => this.boutPhase(duel, now, was);
    this.ui.objective(bout ? `Đấu trường: chờ ${bout.foe}` : link(room, duel.link.room));
    await this.engine.warmUp();
    if (this.duel !== duel) return null;
    if (lost) { this.state = 'playing'; void this.toTitle('Mất kết nối với võ đài'); return null; }
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner('Võ Đài Hoa Sơn', bout ? `Hạ đối thủ ${DUEL.goal} lần để thắng` : 'Lấy võ kết bạn');
    this.audio.setMode('combat');
    this.input.requestLock();
    duel.live = true;
    this.play();
    if (document.hidden) { this.pause(); this.watchHidden(); }
    return null;
  }
  /** Trận có giờ sang giai đoạn mới: báo cho người chơi, và mở hay đóng bảng kết quả. */
  private boutPhase(duel: Duel, p: Phase, was: Phase): void {
    const { ui, audio } = this, m = duel.meta;
    if (this.duel !== duel) return;
    this.dialT = 0;
    if (p === 'over') {
      const res = duel.final;
      if (!res) return;
      this.halt(); audio.duck(false); audio.play(res.win === duel.link.slot ? 'breakthrough' : 'gong', 0.8);
      ui.bout.show({ res, me: duel.link.slot, home: this.backTo ? 'Về Tiên Thành' : 'Về màn hình chính', again: () => { duel.ready = true; }, swap: () => ui.fighter.open(), law: (r) => duel.setLaw(r), quit: () => void this.toTitle() });
      return;
    }
    if (was === 'over') { ui.hideScreens(); this.input.requestLock(); this.play(); }
    if (p === 'ready') { audio.play('gong', 0.4); if (m?.sd) ui.areaBanner('Nhất Kiếm Định Thắng Thua', duel.out ? 'Người dẫn đầu phân định, bạn đứng xem' : 'Hạ trước là thắng, kết giới co dần', true, true); }
    else if (p === 'play' && m) { audio.play('gong', 0.9); ui.areaBanner('Khai Chiến', ruleText({ secs: m.s, goal: m.g }), true); }
    else if (p === 'sudden') { audio.play('gong', 0.9); ui.areaBanner('Xuất Kiếm', duel.out ? '' : 'Một nhát định thắng thua', true); }
    else if (p === 'settle') { audio.play('gong', 0.6); ui.areaBanner('Dừng Tay', 'Đang phân định', true); }
  }
  /** Vừa đăng ký nhân vật khác khi đang ở trên đài. */
  private fighterPicked(): void {
    const d = this.duel, a = fighterAvatar((this.input.loadProgress() ?? newProgress()).avatar, readFighter()), who = HEROES[a.hero].name;
    if (!d) return;
    if (d.bout) { this.ui.notice(`${who} sẽ ra sân từ trận sau`, 'info'); return; }
    this.ui.notice(d.swap(a) ? `${who} lên đài!` : `${who} sẽ thay vào lần hồi sinh tới`, 'gold');
  }
  private dialT = 0;
  private dialWas = '';
  /** Đồng hồ trận đấu: đọc mười lần mỗi giây, chữ và tiếng chỉ đổi khi sang giây mới. */
  private tickDial(dt: number, duel: Duel): void {
    if ((this.dialT -= dt) > 0) return;
    this.dialT = 0.1;
    const d = duel.dial, key = d ? `${d.count}|${d.left}` : '';
    this.ui.dial.show(d);
    if (key !== this.dialWas && d) { if (d.count) this.audio.play('ui', 1.6); else if (d.hot && d.left === BOUT.hot) this.audio.play('gong', 0.35); else if (d.hot && d.left > 0 && d.left <= BOUT.tick) this.audio.play('ui', 1.4); }
    this.dialWas = key;
    if (duel.phase === 'over' && duel.meta) this.ui.bout.tick({ res: duel.final, rest: duel.rest, votes: duel.votes, keeper: duel.keeper, rule: { secs: duel.meta.s, goal: duel.meta.g }, ready: duel.ready });
  }
  /** Trận tính điểm xong hoặc mình bỏ dở: khai với máy chủ, rồi chờ đủ hai bên để biết điểm. */
  private boutEnded(duel: Duel, v: Verdict): void {
    const m = duel.bout?.m ?? '', foe = duel.bout?.foe ?? '', here = (): boolean => this.duel === duel && this.state === 'spoils';
    const WORDS: Record<Verdict, string> = { w: 'Thắng Trận', left: 'Đối Thủ Bỏ Đài', l: 'Bại Trận', d: 'Bất Phân Thắng Bại', broke: 'Bỏ Đài', none: 'Đối Thủ Không Tới' };
    const show = (line: string, title = WORDS[v], won = v === 'w' || v === 'left'): void => { if (here()) this.ui.showSpoils({ won, title, line, loot: [], acts: [['Tìm trận khác', () => void this.toTitle().then(() => this.ui.rank.again())], ['Đổi nhân vật', () => this.ui.fighter.open(() => void this.toTitle().then(() => this.ui.rank.again()))], ['Về màn hình chính', () => void this.toTitle().then(() => this.ui.rank.open('arena'))]] }); };
    if (this.state !== 'loading' && v !== 'broke') { this.state = 'spoils'; this.engine.paused = false; this.input.active = false; this.ui.releaseTouch(); this.ui.hidePause(); this.input.clear(); this.input.releaseLock(); this.audio.play(v === 'w' || v === 'left' ? 'breakthrough' : 'gong', 0.8); show(v === 'none' ? 'Trận này không tính điểm.' : 'Đang chờ máy chủ chấm điểm…'); }
    void (async () => {
      for (let i = 0; i < 14; i++) {
        const r = await this.ledger.rank({ op: 'done', m, r: v });
        if (typeof r !== 'string' && r.out) {
          const o = r.out, sign = o.delta > 0 ? `+${o.delta}` : String(o.delta);
          show(o.res === 'void' ? 'Trận này không tính điểm.' : `Gặp ${foe}: ${sign} điểm, giờ là ${o.elo}.`, o.res === 'w' ? 'Thắng Trận' : o.res === 'l' ? 'Bại Trận' : o.res === 'd' ? 'Bất Phân Thắng Bại' : WORDS[v], o.res === 'w');
          return;
        }
        await new Promise((ok) => setTimeout(ok, i < 3 ? 2000 : 5000));
      }
      show('Chưa nối được máy chủ, điểm sẽ được chấm sau.');
    })();
  }
  // ───────────── Thiên Yêu ─────────────
  private raidT = 0;
  private bellT = 0;
  private raidWas: boolean | null = null;
  /** Xin một lượt đánh, tìm đội cùng tầm rồi vào trận. */
  private async openRaid(): Promise<string | null> {
    const p = this.input.loadProgress(), r = await this.ledger.rank({ op: 'raid' });
    if (typeof r === 'string') return r;
    if (!p || !r.boss || !isCave(r.boss.c)) return 'Chưa gọi được Thiên Yêu, thử lại sau.';
    this.raidHp = r.boss;
    const c = r.boss.c;
    return this.openCave({ how: 'raid', c, g: topGrade(Math.floor(p.realm / 2) * 2), room: '' }, p.name || 'Vô Danh');
  }
  private raidHp: Boss | null = null;
  // ───────────── Bang chiến ─────────────
  private warLand: LandId = 'kim';
  private async openWar(l: LandId): Promise<string | null> {
    if (this.state !== 'title') { this.backTo = ''; await this.toTitle(); }
    const p = this.input.loadProgress(), r = await this.ledger.war({ op: 'march', l }), c = LANDS[l].cave;
    if (typeof r === 'string') return r;
    if (!p || !isCave(c)) return 'Chưa ra trận được, thử lại sau.';
    this.warLand = l;
    return this.openCave({ how: 'war', c, g: topGrade(p.realm), room: '' }, p.name || 'Vô Danh');
  }
  private async tellWar(c: Cave): Promise<WarView | null> { const r = await this.ledger.war({ op: 'hit', p: c.points }); return typeof r === 'string' ? null : r.war ?? null; }
  private warEnded(c: Cave, won: boolean): void {
    const pts = Math.round(c.points), land = LANDS[this.warLand], home = (): void => void this.toTitle().then(() => this.ui.social.open('war')), again: [string, () => void] = ['Công phá lượt nữa', () => void this.openWar(this.warLand).then((why) => { if (why) this.ui.social.open('war', why); })];
    const show = (line: string, left = 0): void => { if (this.cave === c && this.state === 'spoils') this.ui.showSpoils({ won, title: won ? 'Đoạt Ấn Linh Địa' : c.clock >= RAID.limit ? 'Hết Giờ' : 'Bại Trận', line, loot: [], acts: [...(left > 0 ? [again] : []), ['Về Tông Môn', home]] }); };
    show(`Bạn góp ${pts} điểm cho ${land.name}. Đang ghi vào sổ chiến…`);
    void this.tellWar(c).then((w) => show(w ? `Bạn góp ${pts} điểm. Tông môn đang có ${w.lands.find((x) => x.id === this.warLand)?.mine ?? 0} điểm ở ${land.name}.` : `Bạn góp ${pts} điểm, nhưng chưa nối được máy chủ để ghi.`, w?.left ?? 0));
  }
  private async tellRaid(c: Cave): Promise<Boss | null> { const r = await this.ledger.rank({ op: 'hit', p: c.points }); if (typeof r !== 'string' && r.boss) this.raidHp = r.boss; return typeof r === 'string' ? null : r.boss ?? null; }
  private raidEnded(c: Cave, won: boolean): void {
    const pts = Math.round(c.points), show = (line: string): void => { if (this.cave === c && this.state === 'spoils') this.ui.showSpoils({ won, title: won ? 'Đánh Lui Thiên Yêu' : c.clock >= RAID.limit ? 'Hết Giờ' : 'Bại Trận', line, loot: [], acts: [['Đánh lượt nữa', () => void this.toTitle().then(async () => { const why = await this.openRaid(); if (why) this.ui.rank.open('boss', why); })], ['Về Tranh Hạng', () => void this.toTitle().then(() => this.ui.rank.open('boss'))]] }); };
    show(`Bạn góp ${pts} điểm. Đang ghi vào máu chung…`);
    void this.tellRaid(c).then((b) => show(b ? `Bạn góp ${pts} điểm. ${b.slain ? 'Thiên Yêu đã bị diệt, thưởng đang về tay bạn!' : `Máu chung còn ${Math.ceil(b.hp)}/${b.max}, bạn còn ${b.left} lượt. Thưởng gửi khi Thiên Yêu rút đi.`}` : `Bạn góp ${pts} điểm, nhưng chưa nối được máy chủ để ghi.`));
  }
  // ───────────── Tiên Thành ─────────────
  private townName = '';
  private cardOf(p: Progress): string { return packCard({ realm: p.realm, upgrades: p.upgrades, kills: p.kills, tower: p.tower, path: p.path, roots: p.roots, talents: p.talents, ...(this.ledger?.on ? { home: this.ledger.id, sect: p.ties.sect?.name, mate: p.ties.mate?.name, master: p.ties.master?.name, title: p.rank.title ?? undefined } : {}) }); }
  /** Vào thành bằng chính nhân vật trong bản lưu. Trả về câu báo lỗi nếu không vào được. */
  private async openTown(room: string, name: string): Promise<string | null> {
    if (this.state !== 'title') return null;
    const p = this.input.loadProgress();
    if (!p) return 'Hãy lập nhân vật trước khi vào thành.';
    this.state = 'loading';
    let town: Town;
    try {
      const { Link, CITY } = await import('../net/link'), look = JSON.stringify(p.avatar), card = this.cardOf(p);
      // Khu cũ kín chỗ thì sang khu khác, còn hơn bị đứng ngoài cổng
      const link = await Link.join(room, name, look, CITY, card).catch((e: unknown) => { if (room.startsWith(CITY.prefix)) return Link.join('', name, look, CITY, card); throw e; });
      await this.fadeOut('Tiên Thành');
      this.progress = p;
      this.player.loadFrom(p); this.started = true;
      this.player.roaming = true;
      this.townName = name;
      town = this.town = new Town(this, link, name, {
        say: (s, text) => { this.ui.town.say(s, s?.name ?? name, text); this.audio.play('ui', 0.35); },
        invited: (s, code) => { this.ui.town.invited(s, code); this.audio.play('gong', 0.35); },
        answer: (s, yes, code) => { this.ui.notice(yes ? `${s.name} nhận lời, ${forCave(code) ? 'vào bí cảnh' : 'lên võ đài'}!` : `${s.name} hẹn khi khác`, yes ? 'gold' : 'info'); if (yes) void (forCave(code) ? this.toCave(code, true) : this.toArena(code)); },
        change: () => this.townCount(),
      });
      if (staying()) void link.leaveCard(name, look, card); else void link.takeCard();
    } catch (e) {
      this.state = 'title';
      this.ui.setFade(false);
      if (e instanceof Error && e.name === 'LinkError') return e.message;
      console.warn('Không vào được Tiên Thành', e);
      return 'Không nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    }
    let lost = false;
    town.onLost = () => { lost = true; void this.toTitle('Mất kết nối với Tiên Thành'); };
    this.engine.steady = true;
    this.clearArea();
    this.hinted.clear();
    this.ui.hideScreens();
    const a = this.world.load('town');
    this.player.rig.setVisible(true);
    this.encounters.setup([], new Set());
    this.vfx.prepareGhosts(this.player.rig);
    await town.prepare();
    town.start();
    const side = (Math.random() - 0.5) * 7;
    this.player.place(a.spawn.x + side, a.spawn.z + Math.random() * 2, a.spawn.yaw);
    this.player.interpolate(1, 0);
    this.cam.snap(this.player.pos.x, this.player.pos.y, this.player.pos.z, a.spawn.yaw);
    await this.engine.warmUp();
    if (this.town !== town) return null;
    if (lost) { this.state = 'playing'; void this.toTitle('Mất kết nối với Tiên Thành'); return null; }
    this.ui.inTown(true);
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner(a.name, a.subtitle);
    this.townCount();
    this.audio.setMode('explore');
    this.input.requestLock();
    this.play();
    this.hint('town', TOUCH ? 'Lại gần ai đó rồi chạm vào tên để xem thẻ. Nút <b>Nói</b> để trò chuyện, nút Thiền để ngồi thiền.' : `Lại gần ai đó rồi nhấn ${K('F')} để xem thẻ. ${K('Enter')} để trò chuyện, ${K('T')} ngồi thiền, ${K('H')} ngự kiếm khi đã Kết Đan.`, 12);
    if (document.hidden) this.watchHidden();
    return null;
  }
  private townCount(): void { if (this.estate) this.ui.objective(this.estate.title); else if (this.town) this.ui.objective(`Khu ${this.town.link.room}, ${this.town.people}/${TOWN.slots} người`); }
  private quitTown(): void {
    const t = this.town;
    if (!t) return;
    this.save();
    if (staying() && !this.estate) void t.link.leaveCard(t.name, JSON.stringify(this.progress.avatar), this.cardOf(this.progress));
    this.town = null;
    this.estate = null;
    this.player.roaming = false;
    this.ui.inTown(false);
    this.engine.steady = false;
    void t.stop();
  }
  // ───────────── Động phủ ─────────────
  /** Từ bảng tu luyện chỉ về nhà được khi không dở trận, dở phòng. */
  private get canGoHome(): boolean { return !this.duel && !this.cave && !this.tower && !this.estate; }
  /** Đang ở thành hoặc đang đi đường thì về nhà, xong lại quay về thành. */
  private async goHome(who: string): Promise<void> {
    const back = this.town && !this.estate ? this.town.link.room : '', name = this.townName;
    if (this.state === 'cultivate') this.closeCultivate();
    if (this.state !== 'playing' && this.state !== 'talk') return;
    await this.toTitle();
    this.backTo = back;
    const err = await this.openHome(who);
    if (!err) return;
    this.backTo = '';
    if (back && !(await this.openTown(back, name))) this.ui.notice(err, 'warn'); else this.ui.openHome(err);
  }
  private async openHome(who: string): Promise<string | null> {
    if (this.state !== 'title') return null;
    const p = this.input.loadProgress(), l = this.ledger;
    if (!p) return 'Hãy lập nhân vật trước đã.';
    this.state = 'loading';
    let host: Home | null = null, link: Link = ALONE;
    if (who && who !== l.id) { const h = l.on ? await l.visit(who) : 'Cần Sổ Tu Sĩ để ghé nhà người khác'; if (typeof h === 'string') { this.state = 'title'; return h || 'Không tìm thấy động phủ này'; } host = h; }
    // Ai đang ở trong nhà thì thấy nhau; mất mạng hoặc hết chỗ thì vẫn vào được, chỉ là không thấy ai
    if (l.on && pkReady()) try { const { Link, CITY } = await import('../net/link'); link = await Link.join(`nha${(host?.id ?? l.id).slice(1, 10)}`, p.name || 'Vô Danh', JSON.stringify(p.avatar), CITY, this.cardOf(p)); } catch { link = ALONE; }
    await this.fadeOut(host ? `Động phủ của ${host.name || 'Vô Danh'}` : 'Động Phủ');
    this.progress = p;
    this.player.loadFrom(p); this.started = true;
    this.player.roaming = true;
    const town = this.town = new Town(this, link, p.name || 'Vô Danh', {
      say: (s, text) => { this.ui.town.say(s, s?.name ?? p.name, text); this.audio.play('ui', 0.35); },
      invited: (s, code) => { this.ui.town.invited(s, code); this.audio.play('gong', 0.35); },
      answer: (s, yes, code) => { this.ui.notice(yes ? `${s.name} nhận lời!` : `${s.name} hẹn khi khác`, yes ? 'gold' : 'info'); if (yes) void (forCave(code) ? this.toCave(code, true) : this.toArena(code)); },
      change: () => this.townCount(),
    }, 'động phủ');
    town.onLost = () => this.ui.notice('Mất kết nối, bằng hữu tạm không thấy nhau', 'warn');
    this.engine.steady = true;
    this.clearArea();
    this.hinted.clear();
    this.ui.hideScreens();
    const a = this.world.load('home') as HomeArea;
    this.estate = new Estate(this, a, host, l, () => { this.openCultivate(); if (this.state === 'cultivate') this.ui.openCultivate(this.player, 'phu'); });
    this.player.rig.setVisible(true);
    this.encounters.setup([], new Set());
    this.vfx.prepareGhosts(this.player.rig);
    town.start();
    this.player.place(a.spawn.x + (Math.random() - 0.5) * 2, a.spawn.z, a.spawn.yaw);
    this.player.interpolate(1, 0);
    this.cam.snap(this.player.pos.x, this.player.pos.y, this.player.pos.z, a.spawn.yaw);
    await this.engine.warmUp();
    if (this.town !== town) return null;
    this.ui.inTown(true);
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner(host ? `Nhà ${host.name || 'Vô Danh'}` : a.name, a.subtitle);
    this.townCount();
    this.audio.setMode('explore');
    this.input.requestLock();
    this.play();
    if (!host) this.hint('home', `Lại gần luống đất, tinh thể hoặc nhà rồi nhấn ${K('F')}. Ngồi thiền ở đâu trong động phủ cũng được Linh Tuyền trợ lực.`);
    if (host && !friends.has(host.id)) { friends.set(host.id, host.name, true); this.ui.notice(`Đã ghi ${host.name || 'Vô Danh'} vào sổ bằng hữu`, 'info'); }
    if (document.hidden) this.watchHidden();
    return null;
  }
  // ───────────── Bí Cảnh ─────────────
  /** Đang đi cùng người khác qua mạng, nên thời gian không dừng cho riêng ai. */
  private get party(): boolean { return this.cave !== null && !this.cave.solo; }
  private async openCave(t: CaveTrip, name: string): Promise<string | null> {
    if (this.state !== 'title') return null;
    const p = this.input.loadProgress();
    if (!p) return 'Hãy lập nhân vật trước khi vào bí cảnh.';
    this.state = 'loading';
    const pair = t.how === 'pair';
    let cave: Cave, meta: CaveMeta = { h: '0', c: pair ? 'tinh' : t.c, g: Math.min(topGrade(p.realm), t.g), n: 1 }, net: Link | null = null;
    try {
      if (t.how === 'raid') { const got = await this.raidTeam(name, p, { ...meta, n: 1 + Math.floor(Math.random() * 900_000) }); if (got) { net = got.net; meta = got.meta; } }
      else if (t.how !== 'solo' && t.how !== 'war') {
        const { Link, CAVERN } = await import('../net/link'), room = t.room || `bc${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => (b % 36).toString(36)).join('')}`;
        net = await Link.join(room, name, JSON.stringify(p.avatar), CAVERN, this.cardOf(p));
        if (pair) {
          // Số lượt chọn ngẫu nhiên: gói quái sót lại từ lần trước mang số khác nên không ai nghe theo
          const m = await net.pairUp({ ...meta, n: 1 + Math.floor(Math.random() * 900_000) });
          if (!m) { await net.leave(); this.state = 'title'; return 'Chưa vào được Song Tu Cảnh, thử lại sau.'; }
          meta = m;
        } else if (t.how === 'make') { meta = { ...meta, h: net.slot }; await net.lead(meta); }
        else {
          // Người rủ có thể tới sau mình vài giây
          let m = await net.readMeta();
          for (let i = 0; !m && i < 12 && forCave(room); i++) { await new Promise((ok) => setTimeout(ok, 900)); m = await net.readMeta(); }
          if (!m || m.h === net.slot) { await net.leave(); this.state = 'title'; return 'Không có đội nào mang mã này.'; }
          meta = m;
        }
      }
      await this.fadeOut(CAVES[meta.c].name);
    } catch (e) {
      void net?.leave();
      this.state = 'title';
      this.ui.setFade(false);
      if (e instanceof Error && e.name === 'LinkError') return e.message;
      console.warn('Không vào được bí cảnh', e);
      return 'Không nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    }
    this.progress = p;
    this.player.loadFrom(p); this.started = true;
    this.hinted.clear();
    let lost = '';
    cave = this.cave = new Cave(this, net, name, meta, this.encounters, { reset: () => { if (this.cave === cave && this.state !== 'loading') this.stageCave(); }, ended: (won) => this.caveEnded(won), lost: (why) => { lost = why; void this.toTitle(why); }, change: () => {} });
    this.engine.steady = net !== null;
    this.clearArea();
    this.ui.hideScreens();
    this.loadCave(cave);
    this.player.rig.setVisible(true);
    this.input.requestLock();
    this.vfx.prepareGhosts(this.player.rig);
    this.stageCave();
    cave.start();
    // Phân thân và Hộ Pháp hiện giữa trận: dựng tạm một lần để shader sẵn sàng
    const dolls = [...new Set<EnemyKind>(['bloodClone', ...cave.fights().flatMap((f) => f.spawns.map((s) => s.kind))])].map((k, i) => { const e = createEnemy(this, k); e.place(this.player.pos.x + i * 1.5 - 4, this.player.pos.z + 6, 0); return e; });
    await this.engine.warmUp();
    for (const e of dolls) e.dispose();
    if (this.cave !== cave) return null;
    if (lost) { this.state = 'playing'; void this.toTitle(lost); return null; }
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner(cave.def.name, t.how === 'raid' || t.how === 'war' ? 'Ba phút, đánh được bao nhiêu góp bấy nhiêu' : cave.def.story ? `Màn ${stageNo(cave.meta.c)}` : `Bậc ${cave.meta.g}${net && !pair ? `, mã đội ${net.room.toUpperCase()}` : ''}`);
    this.play();
    if (pair) this.hint('songtu', 'Đứng gần nhau thì cả hai mạnh thêm 25%, xa nhau thì nội lực ngừng hồi. Người ấy vào sau cũng được, nhưng phải có cả hai lúc dẹp xong thì mới tính là song tu.', 12);
    else if (net && !cave.guest && t.how !== 'raid') this.hint('cave', `Mã đội: <b>${net.room.toUpperCase()}</b>. Gửi cho bạn bè để họ nhập ở mục Bí Cảnh, hoặc cứ đi trước, họ vào sau cũng được.`, 14);
    if (document.hidden) { this.leave(); this.watchHidden(); }
    return null;
  }
  /** Ghép đội săn Thiên Yêu. Không có mạng hoặc không có đội thì trả null và đi một mình, vì lượt đánh đã tính rồi. */
  private async raidTeam(name: string, p: Progress, want: CaveMeta): Promise<{ net: Link; meta: CaveMeta } | null> {
    const { Link, CAVERN, raidPlace } = await import('../net/link'), tier = Math.floor(p.realm / 2);
    let net: Link | null = null;
    try {
      net = await Link.join('', name, JSON.stringify(p.avatar), raidPlace(tier), this.cardOf(p));
      let meta = await net.pairUp(want);
      const f = meta && meta.h !== net.slot ? await net.readFoes() : null;
      // Đội đã đánh được một lúc hoặc vừa xong thì mở đội riêng
      if (!meta || meta.c !== want.c || (f && (f.end || f.t > RAID_LATE * 1000))) {
        await net.leave();
        net = await Link.join(`yr${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('')}`, name, JSON.stringify(p.avatar), CAVERN, this.cardOf(p));
        meta = await net.pairUp(want);
      }
      if (meta) return { net, meta };
    } catch (e) { console.warn('Không ghép được đội săn', e); }
    void net?.leave();
    return null;
  }
  /** Bí cảnh đang dựng trong cảnh, để chơi lại không phải nạp lại. */
  private caveMap = '';
  private loadCave(cave: Cave): void {
    const c = cave.meta.c, door = caveDoor(c), { site, area } = cave.def, place = this.world.load(site ? 'wild' : area, { ...CAVE_LOOKS[c], ...(site ? { site } : {}) });
    if (door) place.spawn = door;
    this.caveMap = c;
  }
  /** Dựng lại một lượt từ đầu, giữ nguyên đội. */
  private stageCave(): void {
    const { cave, player } = this;
    if (!cave) return;
    cave.muster();
    this.clearArea();
    this.ui.hideScreens();
    if (this.caveMap !== cave.meta.c) this.loadCave(cave);
    this.encounters.setup(cave.fights(), new Set());
    if (cave.def.story) this.folk.enter(cave.meta.c);
    if (!player.alive) player.revive();
    player.restock(); player.hp = player.maxHp; player.mp = player.maxMp;
    this.spawnPlayer();
    player.moveBy((Number(cave.link.slot) - 1) * 1.5 * (cave.solo ? 0 : 1), 0);
    if (this.state === 'spoils') { this.input.requestLock(); this.play(); }
  }
  private caveEnded(won: boolean): void {
    const { cave, player } = this;
    if (!cave || !['playing', 'paused', 'cultivate', 'talk'].includes(this.state)) return;
    if (this.state === 'cultivate') this.closeCultivate();
    this.stones.collectAll();
    this.world.setBloodMoon(false);
    const raid = !!cave.def.raid, war = !!cave.def.war, loot: string[] = [], r = won && !raid && !war ? player.do({ t: 'clear', g: cave.meta.g, c: cave.meta.c, w: [...cave.mates.values()].flatMap((q) => q.card.home ?? []) }) : null, m = Math.floor(cave.clock / 60), s = Math.floor(cave.clock % 60);
    // Bại trận không về tay không: được chút tu vi, và lần sau vào lại nơi này mạnh hơn
    const along = won ? 1 : cave.along, f = !won && !raid && !war ? player.do({ t: 'fail', c: cave.meta.c, p: along }) : null;
    if (f?.ok) loot.push(`<b>Khổ luyện ${f.n}/${GRIT.max}</b>: ở nơi này ${gritText(f.n ?? 0)}, cho tới khi dẹp xong`, `Đi được ${Math.round(along * 100)}% đường`, ...(f.tu ? [`Tu vi +${f.tu}`] : []));
    if (r?.ok) {
      loot.push(`${r.stones} Linh Thạch`, `Tu vi +${r.tu}`, ...Object.entries(r.mats ?? {}).map(([k, n]) => `${n} ${MATS[k as MatId].name}`));
      if (r.merit) loot.push(`${r.merit} cống hiến`);
      if (r.first) loot.push(`<b>Lần đầu ${cave.def.story ? 'qua màn này' : 'dẹp bí cảnh này'}</b>`);
      if (r.item) loot.unshift(`<b style="color:${TIERS[r.item.tier].css}">${itemName(r.item)}</b>, ${TIERS[r.item.tier].name.toLowerCase()}`);
    }
    this.save();
    if (this.auto.on) {
      const go = this.auto.score(won) && !raid && !war;
      loot.push(`Treo máy: ${this.auto.runs} lượt, dẹp xong ${this.auto.wins}`);
      if (!go) { if (!raid && !war) loot.push('Thua liền nhiều lượt nên đã dừng. Nâng căn cơ, trang bị hoặc chọn bậc thấp hơn rồi thử lại.'); this.setAuto(false); }
    }
    this.halt();
    this.audio.play(won ? 'breakthrough' : 'gong', 0.8);
    if (raid) { this.raidEnded(cave, won); return; }
    if (war) { this.warEnded(cave, won); return; }
    if (cave.def.story) {
      const next = won ? this.onward() : { act: null, why: '' }, again: [string, () => void] = [won ? 'Đi lại màn này' : 'Đánh lại', () => { if (this.state === 'spoils') this.cave?.again(); }];
      this.ui.showSpoils({ won, title: won ? 'Qua Màn' : 'Bại Trận', line: won ? `${stageName(cave.meta.c)}, ${m} phút ${s} giây.${next.why ? ` ${next.why}` : ''}` : `${cave.def.name} chưa qua được. Ngã một lần là hiểu nó thêm một lần, vào lại sẽ mạnh hơn.`, loot, acts: [...(next.act ? [next.act] : []), again, ['Về màn hình chính', () => void this.toTitle()]] });
      return;
    }
    this.ui.showCaveEnd({ won, title: won ? 'Phá Giải Bí Cảnh' : 'Bí Cảnh Khép Lại', line: won ? `${cave.def.name} bậc ${cave.meta.g}, ${m} phút ${s} giây.` : `${cave.solo ? 'Bạn' : 'Cả đội'} đã ngã xuống. Ngã một lần là hiểu nơi này thêm một lần, vào lại sẽ mạnh hơn.`, loot, again: cave.guest ? null : 'Đi lượt nữa' });
  }
  private quitCave(): void {
    const c = this.cave;
    if (!c) return;
    this.save();
    this.cave = null;
    this.engine.steady = false;
    this.ui.party(null); this.ui.mates([], this.engine.camera);
    void c.stop();
  }
  private partyT = 0;
  private showParty(dt: number): void {
    const { cave: c, player: p } = this;
    if (!c) return;
    this.ui.mates([...c.mates.values()].filter((m) => m.foe.rig.root.visible).map((m) => ({ id: m.slot, name: m.name, at: this.mateAt.clone().copy(m.foe.renderPos).setY(m.foe.renderPos.y + (m.foe.alive ? 2.05 : 0.9)), down: !m.foe.alive })), this.engine.camera);
    if (c.solo || (this.partyT -= dt) > 0) return;
    this.partyT = 0.2;
    this.ui.party([{ name: c.name, realm: p.realm, hp: p.hp / p.maxHp, alive: p.alive, lead: !c.guest, me: true, down: c.downT }, ...[...c.mates.values()].map((m) => ({ name: m.name, realm: m.card.realm, hp: m.foe.hp / m.foe.maxHp, alive: m.foe.alive, lead: m.slot === c.meta.h, me: false, down: 0, note: c.bond > 0 ? 'Kề vai +25%' : c.bond < 0 ? 'Đang xa nhau' : undefined }))]);
  }
  private readonly mateAt = new THREE.Vector3();
  /** Từ thành rủ nhau vào bí cảnh, xong thì về lại khu cũ. */
  private async toCave(room: string, lead: boolean): Promise<void> {
    const t = this.town;
    if (!t || (this.state !== 'playing' && this.state !== 'talk' && this.state !== 'paused')) return;
    const { name } = t, back = t.link.room, trip = lastTrip(this.player.realm);
    this.state = 'loading';
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch();
    this.ui.hideScreens();
    await this.fadeOut('Bí Cảnh');
    this.quitTown();
    this.clearArea();
    this.state = 'title';
    this.backTo = back;
    const err = await this.openCave({ how: lead ? 'make' : 'join', ...trip, room }, name);
    if (err) { this.backTo = ''; this.state = 'title'; const again = await this.openTown(back, name); if (again) void this.enterTitleWith(again); else this.ui.notice(err, 'warn'); }
  }
  /** Từ thành lên võ đài riêng của hai người, xong trận thì về lại khu cũ. */
  private async toArena(room: string): Promise<void> {
    const t = this.town;
    if (!t || (this.state !== 'playing' && this.state !== 'talk' && this.state !== 'paused')) return;
    const { name } = t, back = t.link.room;
    this.state = 'loading';
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch();
    this.ui.hideScreens();
    await this.fadeOut('Võ Đài Hoa Sơn');
    this.quitTown();
    this.clearArea();
    this.state = 'title';
    this.backTo = back;
    const err = await this.openDuel(room, name, null, ruleOfRoom(room));
    if (err) { this.backTo = ''; this.state = 'title'; const again = await this.openTown(back, name); if (again) void this.enterTitleWith(again); else this.ui.notice(err, 'warn'); }
  }
  private async enterTitleWith(why: string): Promise<void> { this.world.load('title'); await this.engine.warmUp(); this.enterTitle(); this.ui.openTown(why); }
  /** Mở thẻ hoặc khung chat: nhân vật đứng yên, thế giới vẫn chạy. */
  private talk(): void {
    if ((!this.town && !this.folk.here) || (this.state !== 'playing' && this.state !== 'talk')) return;
    this.state = 'talk';
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    this.input.releaseLock();
    this.ui.prompt(null);
  }
  private hiddenAt = 0;
  /** Ẩn tab quá lâu thì nhường chỗ, tránh đứng im bất tử trong võ đài. */
  private watchHidden(): void {
    this.hiddenAt = document.hidden ? performance.now() : 0;
    if (document.hidden && this.party) setTimeout(() => { if (this.party && this.hiddenAt && performance.now() - this.hiddenAt > TOWN.hiddenKick - 200) void this.toTitle('Rời bí cảnh vì vắng mặt quá lâu'); }, TOWN.hiddenKick);
    if (document.hidden && this.town) setTimeout(() => { if (this.town && this.hiddenAt && performance.now() - this.hiddenAt > TOWN.hiddenKick - 200) void this.toTitle('Rời thành vì vắng mặt quá lâu'); }, TOWN.hiddenKick);
    if (document.hidden) setTimeout(() => { if (this.duel && this.hiddenAt && performance.now() - this.hiddenAt > PK.hiddenKick - 200) void this.toTitle('Rời võ đài vì vắng mặt quá lâu'); }, PK.hiddenKick);
  }

  // ───────────── Vạn Ma Tháp ─────────────
  /** Lên tháp. Khu vực và các trận đã dọn của cốt truyện giữ nguyên, chỉ Linh Thạch, tu vi và kỷ lục tầng được ghi lại. */
  private async enterTower(p: Progress): Promise<void> {
    this.state = 'loading';
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.requestLock();
    await this.fadeOut('Vạn Ma Tháp');
    this.clearArea();
    this.progress = p;
    this.player.loadFrom(p); this.started = true;
    this.hinted.clear();
    this.ui.hideScreens();
    this.world.load(TOWER_AREA);
    this.player.rig.setVisible(true);
    this.climb();
    this.vfx.prepareGhosts(this.player.rig);
    // Dựng tạm mỗi loại địch một tên để shader sẵn sàng trước khi vào trận
    const dolls = TOWER_KINDS.map((k, i) => { const e = createEnemy(this, k); e.place(i * 2 - 5, TOWER.arena.z, 0); return e; });
    await this.engine.warmUp();
    for (const e of dolls) e.dispose();
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.play();
    this.hint('tower', `Dọn sạch mỗi tầng để lên cao hơn, cứ ${TOWER.bossEvery} tầng gặp một Boss. Lúc nghỉ có thể nhấn ${K('C')} để tu luyện.`, 9);
  }
  /** Bắt đầu một lượt từ mốc Boss gần nhất. */
  private climb(): void {
    this.encounters.setup([], new Set());
    const gate = this.world.area.encounters.find((e) => e.gate)?.gate;
    if (gate) this.encounters.closeGate(gate);
    this.towerPurse = this.player.stones; this.boons = []; this.player.boons = []; this.player.recompute(true);
    this.tower = new Tower(this, this.progress.tower, {
      onFloor: (f, boss) => {
        if (boss) { this.audio.play('gong'); this.ui.areaBanner(boss.def.name, `Trấn thủ tầng ${f.n}`, true); this.lockTarget = boss; }
        else this.ui.areaBanner(`Tầng ${f.n}`, 'Ma chướng hiện hình', true);
      },
      onCleared: (f) => {
        const p = this.player, record = f.n > p.tower;
        p.do({ t: 'floor', n: f.n });
        this.progress.tower = p.tower;
        this.world.setBloodMoon(false);
        if (f.boss) { p.restock(); p.hp = p.maxHp; p.mp = p.maxMp; }
        else { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * TOWER.heal); p.mp = Math.min(p.maxMp, p.mp + p.maxMp * TOWER.heal); }
        this.vfx.aura(p.pos, JADE, 40, 1.3, true);
        this.audio.play('upgrade');
        this.ui.notice(f.boss ? `Hạ Boss tầng ${f.n}: hồi đầy, lần sau vào thẳng tầng ${f.n + 1}` : record ? `Kỷ lục mới: tầng ${f.n}` : `Đã vượt tầng ${f.n}`, 'gold');
        this.save();
        this.boonWait = 0.9; this.boonBoss = f.boss;
      },
    });
    const a = TOWER.arena;
    this.player.place(a.x, a.z - 6, 0);
    this.player.interpolate(1, 0);
    this.cam.snap(this.player.pos.x, this.player.pos.y, this.player.pos.z, 0);
  }

  // ───────────── Dung mạo ─────────────
  private async openAvatar(fresh: boolean): Promise<void> {
    if (this.state !== 'title') return;
    const save = this.input.loadProgress();
    this.avatarNew = fresh || !save;
    this.state = 'loading';
    await this.fadeOut();
    this.world.load('stage');
    const a = save?.avatar ?? defaultAvatar();
    U.uNear.value = 0.05;
    this.player.setAvatar(a);
    this.player.place(AVATAR_SPOT.x, AVATAR_SPOT.z, AVATAR_SPOT.yaw);
    this.player.pos.y = this.player.prev.y = this.collision.heightAt(AVATAR_SPOT.x, AVATAR_SPOT.z);
    this.player.rig.stop(0.01);
    this.player.rig.setVisible(true);
    this.avatarView.yaw = 0;
    // Bản lưu cũ chưa chọn đường tu thì được chọn một lần khi vào đây
    const choose = this.avatarNew || !save?.path;
    this.avatarView.k = READY_MADE || choose ? 0 : 1; this.avatarView.side = choose && !READY_MADE ? 0 : 1;
    this.ui.avatar.looks = this.avatarNew ? [] : save?.rank.looks ?? [];
    this.ui.openAvatar(a, this.avatarNew ? 'Nhập giang hồ' : 'Lưu dung mạo', choose, this.avatarNew);
    this.flushAvatar();
    await this.engine.warmUp();
    this.state = 'avatar';
    this.ui.setFade(false);
  }
  private previewAvatar(a: Avatar, faceOnly: boolean): void {
    // Gộp nhiều thay đổi trong cùng một khung hình
    this.pendingAvatar = { a, faceOnly: faceOnly && (this.pendingAvatar?.faceOnly ?? true) };
  }
  private flushAvatar(): void { if (this.pendingAvatar) { this.player.setAvatar(this.pendingAvatar.a, this.pendingAvatar.faceOnly); this.pendingAvatar = null; } }
  private async closeAvatar(): Promise<void> {
    if (this.state !== 'avatar') return;
    this.pendingAvatar = null;
    U.uNear.value = NEAR_FADE;
    this.state = 'loading';
    await this.fadeOut();
    this.player.rig.setVisible(false);
    this.world.load('title');
    await this.engine.warmUp();
    this.enterTitle();
  }
  private finishAvatar(a: Avatar, setup: Setup | null): void {
    if (this.state !== 'avatar') return;
    const born = setup ? { ...setup, seed: 1 + Math.floor(Math.random() * 999999) } : {};
    const grow = (p: Progress): Progress => { const n: Progress = { ...p, ...born, avatar: a, skills: [...p.skills] }; if (setup) learnGifts(n); return n; };
    if (this.avatarNew) { this.pendingAvatar = null; U.uNear.value = NEAR_FADE; this.begin(grow(newProgress())); this.register(); return; }
    const save = this.input.loadProgress();
    if (save) this.input.saveProgress(grow(save));
    void this.closeAvatar();
  }
  /** Tiếp tục: đã phá đảo ba màn chính thì đi màn kế tiếp của hành trình mới, chưa thì về đúng khu vực đang dở. */
  private carryOn(p: Progress): void {
    const id = p.loops ? nextStory(p.trips) : null;
    if (!id) { this.begin(p); return; }
    const why = stageLock(id, p);
    if (why) this.ui.openAtlas(p, `${why} để vào ${CAVES[id].name}. Bí cảnh và nhiệm vụ cho nhiều tu vi nhất.`, id);
    else void this.stage(id);
  }
  /** Vào một màn bất kỳ đã mở, từ màn hình chính hoặc từ bảng kết quả. */
  private async stage(id: StageId): Promise<void> {
    if (this.state !== 'title') { this.backTo = ''; await this.toTitle(); }
    const p = this.input.loadProgress();
    if (!p || this.state !== 'title') return;
    if (!isCave(id)) { this.begin({ ...p, area: id, cleared: p.cleared.filter((c) => !c.startsWith(`${id}:`)), finished: false }); return; }
    const err = stageLock(id, p) || (await this.openCave({ how: 'solo', c: id, g: storyGrade(id), room: '' }, p.name || 'Vô Danh'));
    if (err) this.ui.openAtlas(p, err, id);
  }
  /** Nút đi màn kế tiếp, hoặc lý do chưa đi được. */
  private onward(): { act: [string, () => void] | null; why: string } {
    const p = this.snapshot(), id = nextStory(p.trips);
    if (!id) return { act: null, why: 'Bạn đã đi hết mười ba màn của hành trình.' };
    const why = stageLock(id, p);
    return why ? { act: null, why: `Màn sau là ${CAVES[id].name}: ${why.charAt(0).toLowerCase()}${why.slice(1)}.` } : { act: [stageName(id), () => void this.stage(id)], why: '' };
  }
  /** Người giao việc đang đứng trong khu. */
  private readonly folk = new Folk(this);
  private folkT = 0; private folkMark = '';
  private showFolk(dt: number): void {
    const f = this.folk.here;
    if (f && (this.folkT -= dt) <= 0) { this.folkT = 0.4; this.folkMark = markOf(this.player.hero(), f.npc.id, this.player.clock()); }
    this.ui.folk.float(f && !this.inCombat ? f.npc : null, this.folk.top(), this.folkMark, this.engine.camera);
  }
  /** Chờ chừng này giây rồi mới hiện bảng qua màn, cho đá kịp bay về. */
  private boardT = 0;
  private showBoard(): void {
    const { portalTo } = this.world.area, i = MAIN.findIndex((m) => m.id === this.world.area.id);
    if (!portalTo || i < 0) return;
    this.stones.collectAll(); this.save();
    this.halt();
    this.ui.showSpoils({ won: true, title: 'Qua Màn', line: `Màn ${i + 1}: ${MAIN[i].name} đã yên. Hành trình đã lưu.`, loot: [`${this.player.stones} Linh Thạch trong túi`, REALMS[this.player.realm].name], acts: [
      ['Màn tiếp theo', () => { if (this.state !== 'spoils') return; this.input.requestLock(); this.audio.play('portal'); void this.enterArea(portalTo); }],
      ['Ở lại', () => { if (this.state !== 'spoils') return; this.ui.hideScreens(); this.input.requestLock(); this.play(); }],
      ['Về màn hình chính', () => void this.toTitle()],
    ] });
  }
  /** Dừng tay để hiện bảng kết quả. */
  private halt(): void {
    this.state = 'spoils';
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch(); this.ui.hidePause();
    this.input.clear(); this.input.releaseLock();
    this.ui.prompt(null);
  }
  private begin(p: Progress): void {
    // Bản lưu đã thắng game: đi tiếp từ khu vực cuối với Boss hồi sinh
    if (p.finished) p = { ...p, finished: false, cleared: p.cleared.filter((c) => c !== 'huashan:1') };
    this.progress = p;
    this.player.loadFrom(p); this.started = true; this.wake();
    this.hinted.clear();
    this.input.requestLock();
    this.save();
    void this.enterArea(p.area);
  }
  private fadeOut(text = ''): Promise<void> {
    this.ui.setFade(true, text);
    return new Promise((r) => setTimeout(r, 480));
  }
  private clearArea(): void {
    this.stones.collectAll();
    for (const e of this.enemies) { e.clearWarnings(); e.dispose(); }
    this.enemies.length = 0;
    this.folk.clear();
    this.lockTarget = null;
    this.encounters.openGate();
    this.projectiles.clear();
    this.swordDrops.clear();
    this.skills.reset();
    this.spells.clear();
    this.vfx.clear();
    this.engine.clearEffects();
    this.world.setBloodMoon(false);
    this.ui.clearTransient();
  }
  private async enterArea(id: AreaId): Promise<void> {
    this.state = 'loading'; this.boardT = 0;
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    await this.fadeOut(AREA_NAMES[id]);
    this.clearArea();
    this.ui.hideScreens();
    const a = this.world.load(id);
    this.progress.area = id;
    this.player.rig.setVisible(true);
    this.spawnPlayer();
    this.encounters.setup(a.encounters, new Set(this.progress.cleared));
    this.updatePortal();
    this.folk.enter(id);
    this.vfx.prepareGhosts(this.player.rig);
    await this.engine.warmUp();
    this.save();
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner(a.name, a.subtitle);
    this.play();
    if (id === 'bamboo') this.hint('move', TOUCH ? `Đặt ngón cái trái để chạy, đẩy mạnh để chạy nhanh. Vuốt nửa phải để xoay nhìn.<br>Giữ ${K('Chuột trái')} để đánh liên hoàn.` : `${K('W')} ${K('A')} ${K('S')} ${K('D')} di chuyển, chuột để xoay nhìn.<br>${K('Chuột trái')} ra kiếm, ${K('Space')} khinh công, ${K('Shift')} né tránh.`, 12);
  }
  private spawnPlayer(): void {
    this.auto.restart();
    const s = this.world.area.spawn;
    this.player.place(s.x, s.z, s.yaw);
    this.player.interpolate(1, 0);
    this.cam.snap(this.player.pos.x, this.player.pos.y, this.player.pos.z, s.yaw);
  }
  private play(): void {
    if (this.awake) { const t = this.awake; this.awake = ''; setTimeout(() => this.ui.notice(t, 'gold'), 2600); }
    this.state = 'playing';
    this.engine.paused = false;
    this.input.clear();
    this.input.active = true;
    this.audio.duck(false);
    if (UPRIGHT?.matches) this.turned();
  }
  private async respawn(): Promise<void> {
    if (this.state !== 'dead') return;
    this.state = 'loading';
    this.input.requestLock();
    await this.fadeOut();
    this.clearArea();
    this.ui.hideScreens();
    this.player.revive();
    if (this.tower) { this.climb(); this.ui.setFade(false); this.play(); return; }
    this.spawnPlayer();
    this.encounters.setup(this.world.area.encounters, new Set(this.progress.cleared));
    this.updatePortal();
    this.ui.setFade(false);
    this.play();
  }
  // ───────────── Bản đồ ─────────────
  /** Ảnh chụp từ trên cao của khu hiện tại, chụp một lần rồi giữ tới khi đổi khu. */
  private chart: { area: unknown; picture: HTMLCanvasElement } | null = null;
  private get siteNow(): SiteId | null { return this.world.area.id === 'home' ? null : siteAt(this.world.area.id, this.cave ? siteOf(this.cave.meta.c) : null); }
  private openMap(): void {
    if (this.state !== 'playing') return;
    if (this.duel || this.tower) { this.ui.notice(this.duel ? 'Trên võ đài không cần bản đồ' : 'Trong tháp chỉ có đường lên', 'warn'); return; }
    this.input.clear(); this.input.releaseLock(); this.ui.releaseTouch(); this.ui.prompt(null);
    const { town, cave } = this, solo = !town && !this.party, p = this.snapshot();
    // Đi một mình thì thế giới đứng lại khi xem bản đồ, trừ lúc đang treo máy
    this.engine.paused = solo && !this.auto.on; this.input.active = this.auto.on;
    const here: StageId | null = cave ? (cave.def.story ? cave.meta.c : null) : isMain(this.world.area.id) ? this.world.area.id : null;
    this.ui.map.open(this.mapView(), stagesOf(p).map((s) => ({ ...s, here: s.id === here })));
    this.audio.play('ui', 0.7);
  }
  private closeMap(): void {
    if (!this.ui.map.shown) return;
    this.ui.map.hide(); this.audio.play('ui', 0.5);
    if (this.state !== 'playing') return;
    this.engine.paused = false; this.input.clear(); this.input.active = true;
    if (!this.auto.on) this.input.requestLock();
  }
  private walkTo(x: number, z: number, label: string): void {
    this.closeMap(); this.auto.walk(x, z);
    if (label) this.ui.notice(`Đang chạy tới ${label}`, 'info');
  }
  private mapView(): MapView | null {
    const { area } = this.world, id = this.siteNow, frame = id ? siteFrame(id) : { x0: -24, x1: 24, z0: -30, z1: 26 }, marks: MapMark[] = [], c = this.cave;
    if (this.chart?.area !== area) this.chart = { area, picture: shootMap(this.engine.renderer, this.engine.scene, frame, 90, TOUCH ? 1100 : 1800, [this.world.sky.mesh, this.player.rig.root, ...this.enemies.map((e) => e.rig.root)]) };
    const seen = new Set<string>(), next = this.encounters.next, states = this.encounters.states(), defs = this.encounters.defs;
    for (const [i, d] of defs.entries()) {
      // Nhiều trận nối nhau ở cùng một bãi thì gộp một dấu
      const key = `${d.x}:${d.z}`, group = defs.filter((q) => `${q.x}:${q.z}` === key), done = group.every((q) => states[defs.indexOf(q)] === 2), boss = group.find((q) => q.boss);
      if (seen.has(key)) continue;
      seen.add(key);
      const chief = boss?.spawns.map((s) => s.kind).find((k) => ENEMIES[k].boss);
      marks.push({ kind: boss ? 'boss' : 'fight', x: d.x, z: d.z, done, next: !!next && `${next.x}:${next.z}` === key, label: chief ? (c ? caveFoe(c.meta.c, ENEMIES[chief]).name : ENEMIES[chief].name) : `Trận ${i + 1}` });
    }
    if (area.shrine) marks.push({ kind: 'shrine', x: area.shrine.x, z: area.shrine.z, label: 'Bồ đoàn' });
    if (area.portal?.active && area.portalTo) marks.push({ kind: 'portal', x: area.portal.x, z: area.portal.z, label: `Sang ${AREA_NAMES[area.portalTo]}`, next: !next });
    if (this.folk.here) { const f = this.folk.here; marks.push({ kind: 'folk', x: f.foe.pos.x, z: f.foe.pos.z, label: f.npc.name }); }
    for (const s of this.town?.souls.values() ?? []) if (s.kind === 'elder') marks.push({ kind: 'folk', x: s.foe.pos.x, z: s.foe.pos.z, label: s.name });
    if (area.id === 'home') marks.push({ kind: 'place', ...VEIN_AT, label: 'Linh mạch' }, { kind: 'place', x: SPRING_AT.x, z: SPRING_AT.z, label: 'Linh tuyền' });
    const trails = id ? [SITES[id].main.map((n) => ({ x: n.x, z: n.z })), ...SITES[id].sides.map((s) => [SITES[id].main[s.from], ...s.nodes].map((n) => ({ x: n.x, z: n.z })))] : [];
    if (id) for (const s of SITES[id].sides) { const n = s.nodes[s.nodes.length - 1]; if (!marks.some((m) => Math.hypot(m.x - n.x, m.z - n.z) < 6)) marks.push({ kind: 'view', x: n.x, z: n.z, label: 'Đài ngắm cảnh' }); }
    return { title: c ? c.def.name : area.name, sub: c ? c.def.twist : area.subtitle, frame, picture: this.chart.picture, trails, marks };
  }
  private trackMap(): void {
    if (!this.ui.map.shown) return;
    const p = this.player, pals = this.cave ? [...this.cave.mates.values()].map((m) => ({ x: m.foe.renderPos.x, z: m.foe.renderPos.z, name: m.name })) : [...(this.town?.souls.values() ?? [])].filter((s) => s.kind !== 'elder').map((s) => ({ x: s.foe.renderPos.x, z: s.foe.renderPos.z, name: s.name }));
    this.ui.map.track(p.renderPos.x, p.renderPos.z, p.yaw, pals);
  }
  // ───────────── Tự động đánh, treo máy ─────────────
  readonly auto = new AutoPilot(this);
  private readonly backstage = new Backstage((dt) => this.behind(dt));
  private autoT = 0;
  private lamp: WakeLockSentinel | null = null;
  setAuto(on: boolean): void {
    if (on && (this.duel || this.town)) { this.ui.notice(this.duel ? 'Tỷ thí phải tự tay đánh' : 'Trong thành không có gì để đánh', 'warn'); this.audio.play('deny'); return; }
    if (on === this.auto.on) return;
    this.auto.toggle(on); this.ui.setAuto(on); this.ledger.calm = this.input.loose = on; this.autoT = 0;
    if (!on) { this.backstage.stop(); this.ui.countdown(null); }
    this.audio.play('ui', 0.7);
    if (this.state === 'playing') this.ui.notice(on ? `Tự động đánh: đang bật. ${TOUCH ? 'Chạm cần gạt' : 'Bấm phím chạy'} là bạn cầm lái` : 'Tự động đánh: đã tắt', 'info');
    if (on) this.hint('treo', `Tự động đi, đánh, uống thuốc và đánh lại khi thua. ${TOUCH ? 'Giữ màn hình sáng, chuyển ứng dụng thì máy sẽ dừng game.' : 'Chuyển sang tab khác vẫn đánh tiếp, đừng đóng tab.'}`, 9);
    if (on) this.input.releaseLock(); // thả chuột để người treo máy làm việc khác
    void this.keepLit();
  }
  /** Giữ màn hình không tắt khi đang treo máy. Trình duyệt không cho thì thôi. */
  private async keepLit(): Promise<void> {
    try {
      if (!this.auto.on) { const l = this.lamp; this.lamp = null; await l?.release(); return; }
      if ((!this.lamp || this.lamp.released) && !document.hidden) this.lamp = await navigator.wakeLock.request('screen');
      if (!this.auto.on) { void this.lamp?.release(); this.lamp = null; }
    } catch { /* máy tiết kiệm pin hoặc không hỗ trợ */ }
  }
  /** Rời tab: đang treo máy một mình thì đánh tiếp ở phía sau, còn lại thì tạm dừng. */
  private leave(): void {
    if (this.auto.on && !this.duel && !this.town && !this.party) { this.backstage.start(); if (this.backstage.running) { this.audio.duck(true); return; } }
    this.pause();
  }
  /** Bảng kết quả hiện lên khi đang treo máy: đếm vài giây rồi tự bấm nút đầu. */
  private autoBoard(dt: number): void {
    if (!this.auto.on || !['spoils', 'dead', 'boon'].includes(this.state)) { if (this.autoT) { this.autoT = 0; this.ui.countdown(null); } return; }
    if (!this.autoT) this.autoT = this.state === 'boon' ? 1.5 : PILOT.board;
    if ((this.autoT -= dt) > 0) { this.ui.countdown(Math.ceil(this.autoT)); return; }
    this.autoT = 0; this.auto.restart(); this.ui.countdown(0);
  }
  private pause(): void {
    if (this.state !== 'playing') return;
    if (this.ui.map.shown) this.ui.map.hide();
    this.state = 'paused';
    // Trong võ đài thời gian không dừng cho riêng ai
    this.engine.paused = !this.duel && !this.town && !this.party;
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    this.input.releaseLock();
    this.audio.duck(true);
    this.save();
    this.ui.showPause('pause', this.backTo ? 'Về Tiên Thành' : this.estate ? 'Rời động phủ' : this.town ? 'Rời Tiên Thành' : this.cave ? 'Rời bí cảnh' : undefined, !!this.duel);
  }
  /** Điện thoại đổi chiều: cầm dọc thì tạm dừng, xoay ngang lại thì chơi tiếp luôn. */
  private turned(): void {
    if (UPRIGHT?.matches) { if (this.state === 'playing') { this.pause(); this.turnPaused = true; } }
    else if (this.turnPaused) { this.turnPaused = false; this.resume(); }
  }
  private turnPaused = false;
  private resume(): void {
    if (this.state !== 'paused') return;
    this.ui.hidePause();
    this.input.requestLock();
    this.play();
  }

  // ───────────── Tu luyện ─────────────
  private openCultivate(): void {
    if (this.state !== 'playing' || !this.player.alive) return;
    if (this.duel) { this.ui.notice('Trong võ đài không thể đả tọa tu luyện', 'warn'); return; }
    if (this.player.state === 'fly') this.player.land();
    if (!this.player.grounded) return;
    if (this.skills.arts.inTrial) { this.ui.notice('Thiên kiếp chưa qua, giữ vững đạo tâm', 'warn'); this.audio.play('deny'); return; }
    if (this.inCombat) { this.ui.notice('Sát khí còn quanh đây, chưa thể đả tọa', 'warn'); this.audio.play('deny'); return; }
    this.state = 'cultivate';
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    this.input.releaseLock();
    this.audio.duck(true);
    this.player.setMeditate(true);
    this.ui.prompt(null);
    const p = this.player;
    // Có thưởng chờ nhận thì mở thẳng bảng nhiệm vụ, trừ khi đang có việc lớn hơn
    this.ui.openCultivate(p, p.due && !p.canBreakthrough() && !p.talentsOwed ? 'nv' : 'tu');
  }
  private closeCultivate(): void {
    if (this.state !== 'cultivate') return;
    this.ui.closeCultivate();
    this.player.setMeditate(false);
    this.save();
    this.input.requestLock();
    this.play();
  }
  /** Trả về lời báo cho hộp nhập. Ở màn hình chính thì cộng thẳng vào bản lưu. */
  private cheat(code: string): { ok: boolean; text: string } {
    if (this.duel) return { ok: false, text: 'Võ đài không nhận mật lệnh' };
    if (this.ledger.on) return { ok: false, text: 'Nhân vật trên máy chủ không nhận mật lệnh. Chọn chơi ngoại tuyến ở Sổ Tu Sĩ để dùng' };
    if (code.trim().toLowerCase() !== CHEAT.code) return { ok: false, text: 'Mật lệnh không đúng' };
    if (this.state === 'title') {
      const save = this.input.loadProgress();
      if (!save) return { ok: false, text: 'Hãy bắt đầu hành tẩu trước rồi nhập lại' };
      this.input.saveProgress({ ...save, stones: CHEAT.stones });
    } else { this.player.do({ t: 'cheat' }); this.save(); }
    this.audio.play('upgrade');
    return { ok: true, text: `Đã nhận đủ ${CHEAT.stones} Linh Thạch` };
  }
  /** Phá đảo rồi hành tẩu lại: tăng vòng qua sổ. */
  private looped(): { cycle: number } { this.player.do({ t: 'loop' }); return { cycle: this.player.cycle }; }
  /** Một việc trong bảng tu luyện: ghi sổ, báo kết quả, vẽ lại bảng. */
  private act(a: Act): void {
    const p = this.player, had = a.t === 'brew' ? PILLS[a.id].name : '', r = p.do(a);
    if (!r.ok) { this.audio.play('deny'); if (r.why) this.ui.notice(r.why, 'warn'); this.ui.renderCultivate(p); return; }
    const got = r.mats ? Object.entries(r.mats).map(([k, n]) => `${n} ${MATS[k as MatId].name}`).join(', ') : '';
    const say = a.t === 'brew' ? (r.n ? `Khai lò: ${r.n} viên ${had}` : 'Hỏng lò, nguyên liệu thành tro') : a.t === 'forge' && r.item ? `Rèn ra ${itemName(r.item)}, ${TIERS[r.item.tier].name.toLowerCase()}` : a.t === 'temper' && r.item ? (r.n ? `Cường hóa thành công: ${itemName(r.item)}` : 'Cường hóa thất bại') : a.t === 'cut' ? `Mài được ${GEMS[a.g].name} cấp 1` : a.t === 'fuse' ? `Gộp thành ${GEMS[a.g].name} cấp ${r.n}` : a.t === 'inlay' && r.item ? `Khảm ${GEMS[a.g].name} vào ${itemName(r.item)}` : a.t === 'pry' ? 'Đã tháo ngọc'
      : a.t === 'eat' && r.tu ? `Tu vi +${r.tu}` : a.t === 'reap' || a.t === 'melt' ? `Nhận ${got}` : a.t === 'vein' ? `Nhận ${r.stones} Linh Thạch` : a.t === 'claim' ? `${r.quest}: tu vi +${r.tu}${r.stones ? `, ${r.stones} Linh Thạch` : ''}${got ? `, ${got}` : ''}` : a.t === 'path' ? `Bước vào đường ${PATHS[a.id].name}` : a.t === 'train' ? `${SKILLS[a.id].name} luyện tới trọng ${r.n}` : a.t === 'forget' ? 'Đã thu lại mọi điểm ngộ tính' : a.t === 'dao' ? `Nhập ${DAOS[a.id].name}` : a.t === 'root' && a.keep ? `Linh căn mới: ${rootName(p.build.roots)}` : '';
    const bad = (a.t === 'brew' || a.t === 'temper') && !r.n, big = a.t === 'dao' || a.t === 'path' || a.t === 'root' || a.t === 'pet' || (a.t === 'forge' && (r.item?.tier ?? 0) >= 3);
    this.audio.play(bad ? 'guardBreak' : big ? 'breakthrough' : ['slot', 'hold', 'wear', 'off'].includes(a.t) ? 'ui' : 'upgrade', big ? 0.8 : 1);
    if (say) this.ui.notice(say, bad ? 'warn' : 'gold');
    this.ui.renderCultivate(p);
    this.save();
  }
  /** Vào game lại: cộng tu vi bế quan từ lần chơi trước. */
  private wake(): void {
    const r = this.player.do({ t: 'wake' });
    if (r.tu && r.away) this.awake = `Bế quan ${span(r.away)}, tu vi +${r.tu}`;
  }
  private awake = '';
  /** Bảng tông môn, đạo lữ, sư đồ: mở được ở màn hình chính lẫn lúc tạm dừng. */
  private readonly socialPort: SocialPort = {
    on: () => this.ledger.on, id: () => this.ledger.id,
    me: () => (this.started && !this.duel ? this.player.hero() : this.input.loadProgress()),
    soc: (op) => (this.duel ? Promise.resolve('Đang tỷ thí, để sau trận') : this.ledger.social(op)),
    learn: (id) => {
      const a: Act = { t: 'sart', id };
      if (this.duel) return 'Đang tỷ thí, để sau trận';
      if (this.started) { const r = this.player.do(a); if (r.ok) { this.audio.play('upgrade'); this.save(); } return r.ok ? null : r.why ?? ''; }
      const p = this.input.loadProgress(), now = this.ledger.now();
      if (!p) return 'Chưa có nhân vật';
      const r = act(p, a, now);
      if (!r.ok) return r.why ?? '';
      this.input.saveProgress(p); this.ledger.push(a, now); this.audio.play('upgrade');
      return null;
    },
    war: (op) => (this.duel ? Promise.resolve('Đang tỷ thí, để sau trận') : this.ledger.war(op)),
    march: (l) => this.openWar(l),
    duo: async (room, g) => { if (this.state !== 'title') { this.backTo = ''; await this.toTitle(); } const p = this.input.loadProgress(); return this.openCave({ how: 'pair', c: 'tinh', g, room }, p?.name || 'Vô Danh'); },
    report: async (who, why, name, say) => { try { const { Link } = await import('../net/link'); return await Link.accuse(who, why, name, say); } catch { return false; } },
    account: () => this.ui.openAccount(),
  };
  /** Sổ ở máy chủ. Chơi ngoại tuyến thì không gửi gì. */
  readonly ledger = new Ledger(LOCAL);
  /** Đã nạp bản lưu vào nhân vật, tức là đang trong một lượt chơi. */
  private started = false;
  private keepBooks(): void {
    const l = this.ledger;
    if (!l.available) return;
    this.player.clock = l.now;
    this.player.onAct = (a, now) => { if (!this.duel) l.push(a, now); };
    l.extra = () => { const p = !this.started || this.duel ? this.input.loadProgress() : this.snapshot(); if (!p) return { extra: '', name: '', path: null }; const { avatar, area, cleared, finished, kills, parries, deaths, playTime } = p; return { extra: JSON.stringify({ avatar, area, cleared, finished, kills, parries, deaths, playTime }), name: p.name, path: p.path }; };
    l.onAsks = () => this.ui.setAsks(l.asks);
    this.ui.social.use(this.socialPort);
    this.ui.rank.use({ on: () => l.on, id: () => l.id, now: l.now, me: () => this.input.loadProgress(), rank: (op) => l.rank(op), account: () => this.ui.openAccount(), bell: () => this.audio.play('gong', 0.7),
      duel: (m) => this.openDuel(m.room, this.input.loadProgress()?.name || 'Vô Danh', { m: m.m, foe: m.foe.name }).then((why) => { if (why) void l.rank({ op: 'done', m: m.m, r: 'none' }); return why; }), raid: () => this.openRaid(),
      wear: (id) => { const p = this.input.loadProgress(), a: Act = { t: 'title', id }, now = l.now(); if (!p) return 'Chưa có nhân vật'; const r = act(p, a, now); if (!r.ok) return r.why ?? ''; this.input.saveProgress(p); l.push(a, now); return null; } });
    this.ui.market.use({ on: () => l.on, now: l.now, me: () => this.input.loadProgress(), market: (op) => l.market(op), account: () => this.ui.openAccount(), coin: () => this.audio.play('upgrade', 0.6) });
    l.onHero = (h, news) => { this.adoptBook(h); for (const n of news) this.ui.notice(n, 'info'); };
    this.ui.setAccount({
      state: () => ({ on: l.on, offline: l.offline, live: l.state, pending: l.pending, save: this.input.loadProgress() !== null }),
      create: async () => { const p = this.input.loadProgress(), h = p && (await l.create(p)); if (!h) return 'Chưa nối được máy chủ, thử lại sau.'; this.adoptBook(h); return null; },
      code: () => l.code(),
      google: () => l.google, bind: (t) => l.bind(t), refresh: () => l.flush(),
      claim: async (c, google) => { const r = await (google ? l.enter(c) : l.claim(c)); if (typeof r === 'string') return r; let x: unknown = {}; try { x = JSON.parse(r.extra || '{}'); } catch { /* giữ mặc định */ } const p = parseProgress(JSON.stringify({ ...newProgress(), ...(x as object), ...r.hero, version: 1 })); if (!p) return 'Sổ hỏng'; l.offline = false; this.input.saveProgress(p); return null; },
      offline: (on) => { l.offline = on; }, closed: () => { if (this.state === 'title') this.enterTitle(); },
    });
  }
  /** Hành trình mới có sổ ngay, không cần đăng ký. Chưa có mạng thì cứ chơi, lập sổ sau ở màn hình chính. */
  private register(): void {
    const l = this.ledger;
    if (!l.available || l.offline) return;
    l.forget();
    void l.create(this.snapshot()).then((h) => { if (h) this.adoptBook(h); });
  }
  /** Nhận số liệu máy chủ tính. Đang ở màn hình chính hay võ đài thì chỉ ghi vào bản lưu. */
  private adoptBook(h: Hero): void {
    if (!this.started || this.duel) { const p = this.input.loadProgress(); if (p) this.input.saveProgress({ ...p, ...h }); return; }
    this.player.adopt(h);
    if (this.state === 'cultivate') this.ui.renderCultivate(this.player);
    this.save();
  }

  /** Hết một tầng tháp: dừng lại chọn một trong ba chúc phúc. */
  private offerBoon(boss: boolean): void {
    if (this.state !== 'playing' || !this.player.alive) return;
    this.state = 'boon'; this.input.active = false; this.ui.releaseTouch(); this.input.clear(); this.input.releaseLock();
    this.ui.showBoons(boonOffer(this.boons, Math.random, boss), this.boons, (id) => {
      if (this.state !== 'boon') return;
      this.boons.push(id); this.player.boons = this.boons.map((b) => BOONS[b].mods); this.player.recompute();
      this.audio.play('breakthrough', 0.7); this.vfx.aura(this.player.pos, JADE, 50, 1.6, true); this.ui.notice(`Chúc phúc: ${BOONS[id].name}`, 'gold');
      this.input.requestLock(); this.play();
    });
  }
  private boons: BoonId[] = [];
  private boonWait = 0;
  private boonBoss = false;
  private buy(id: UpgradeId): void {
    if (!this.player.buyUpgrade(id)) return;
    this.audio.play('upgrade');
    this.vfx.aura(this.player.pos, JADE, 30, 1.2, true);
    this.ui.renderCultivate(this.player);
    this.save();
  }
  private learn(id: SkillId): void {
    if (!this.player.learn(id)) return;
    this.audio.play('breakthrough', 0.8);
    this.ui.renderCultivate(this.player);
    this.ui.notice(SKILLS[id].key ? `Lĩnh ngộ ${artText(this.player.arms, id).name}, nhấn ${SKILLS[id].key} để thi triển` : this.player.carried.indexOf(id as SlotArt) >= 0 ? `Lĩnh ngộ ${artText(this.player.arms, id).name}, đang nằm ở ô ${this.player.carried.indexOf(id as SlotArt) + 1}` : `Lĩnh ngộ ${artText(this.player.arms, id).name}. Bốn ô đã đầy, chọn ô để đổi chiêu`, 'gold');
    this.vfx.ring(this.player.pos.x, this.player.pos.y, this.player.pos.z, 4, JADE, 0.9);
    this.save();
  }
  private talent(id: TalentId): void {
    if (!this.player.pickTalent(id)) return;
    this.audio.play('breakthrough', 0.8);
    this.vfx.aura(this.player.pos, JADE, 60, 2, true);
    this.ui.renderCultivate(this.player);
    this.ui.notice(`Ngộ đạo: ${TALENTS[id].name}`, 'gold');
    this.save();
  }
  /** Cảnh giới có thiên kiếp thì phải vượt xong mới lên, chết hay thoát giữa chừng coi như chưa độ. */
  private breakthrough(): void {
    const next = REALMS[this.player.realm + 1];
    if (!next || !this.player.canBreakthrough()) return;
    if (!next.tribulation) { this.ascend(); return; }
    const pills = this.player.build.pills;
    this.closeCultivate();
    this.skills.arts.tribulation(next.tribulation, pills, (ok) => {
      const p = this.player;
      if (ok) { this.ascend(); this.hint('talent', `Cảnh giới mới mở ra một lần <b>ngộ đạo</b>: vào ${K('C')} để chọn thiên phú.`, 9); return; }
      const lost = p.do({ t: 'fell' }).lost ?? 0;
      p.hp = Math.max(1, Math.min(p.hp, Math.round(p.maxHp * 0.2)));
      p.mp = 0;
      this.engine.hurtFlash(1);
      this.audio.play('guardBreak');
      this.ui.notice(`Độ kiếp thất bại, trọng thương, tiêu tan ${lost} linh thạch`, 'warn');
      this.save();
    });
  }
  private ascend(): void {
    if (!this.player.breakthrough()) return;
    this.audio.play('breakthrough');
    this.world.flash(0.9);
    this.vfx.ring(this.player.pos.x, this.player.pos.y, this.player.pos.z, 7, JADE, 1.1);
    this.vfx.aura(this.player.pos, JADE, 90, 2.4, true);
    if (this.state === 'cultivate') this.ui.renderCultivate(this.player);
    this.save();
    const r = REALMS[this.player.realm];
    this.ui.notice(`Đột phá ${r.name}: ${r.power}`, 'gold');
    if (this.player.realm === REALM.fly) this.hint('fly', `Đã kết đan, có thể <b>ngự kiếm phi hành</b>: nhấn ${K('H')} để đạp kiếm bay, giữ ${K('Space')} lên cao, giữ ${K('Chuột phải')} hạ thấp.`, 14);
    if (this.player.realm === REALM.rebirth) this.hint('dharma', `Nguyên Anh đã thành: đã lĩnh ngộ <b>Pháp Tướng</b>. Mở ${K('C')} để đặt vào một trong bốn ô chiêu.`, 12);
  }
  /** Nghỉ ở bồ đoàn: hồi đầy, nạp linh tửu, lưu, và quái thường xuất hiện lại để có thể luyện thêm. */
  private rest(): void {
    this.player.revive();
    this.audio.play('upgrade');
    this.vfx.aura(this.player.pos, JADE, 50, 1.3, true);
    const bosses = new Set(this.world.area.encounters.filter((e) => e.boss && this.progress.cleared.includes(e.id)).map((e) => e.id));
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
    this.lockTarget = null;
    this.encounters.setup(this.world.area.encounters, bosses);
    this.save();
    this.openCultivate();
  }

  // ───────────── Tiến trình ─────────────
  private snapshot(): Progress {
    const p = this.player;
    return structuredClone({ ...this.progress, ...p.hero() });
  }
  /** Chỉ ghi khi người đang điều khiển đúng là nhân vật chính: lúc vào và rời võ đài có quãng chưa có hoặc vừa hết trận mà thân vẫn là người xuất chiến. */
  private save(): void { if (this.started && this.state !== 'title' && !this.duel) { this.progress = this.snapshot(); this.input.saveProgress(this.progress); this.ledger.keep(); } }
  private updatePortal(): void {
    const a = this.world.area, open = a.encounters.every((e) => this.progress.cleared.includes(e.id));
    if (a.portal) a.portal.active = open;
    const next = this.encounters.next;
    this.ui.objective(open && a.portal ? 'Bước qua cổng dịch chuyển' : next?.boss ? (a.id === 'huashan' ? 'Quyết chiến Huyết Ma Kiếm Tôn' : 'Đánh bại Thiết Chưởng Hộ Pháp') : a.id === 'bamboo' ? 'Quét sạch sơn tặc trong rừng trúc' : a.id === 'temple' ? 'Tiến lên đại điện cổ tự' : 'Theo đường sống núi lên võ đài');
  }
  /** Lăn chuột hoặc chụm ngón: kéo camera gần hay xa, nhớ cho lần sau. */
  private zoom(by: number): void {
    if (!by) return;
    this.cam.reach = this.settings.reach = clamp(this.cam.reach + by, REACH[0], REACH[1]); this.ui.setReach(this.cam.reach);
    this.input.saveSettings(this.settings);
  }
  private applySettings(s: Settings): void {
    const changed = s.quality !== this.settings.quality || this.state === 'loading';
    this.settings = s;
    this.input.sensitivity = s.sensitivity;
    this.cam.reach = s.reach;
    this.cam.follow = s.follow ?? 1; this.input.flip = s.flip === true;
    this.audio.setVolumes(s);
    if (changed) this.engine.setQuality(s.quality);
    this.input.saveSettings(s);
  }
  private hint(id: string, html: string, dur?: number): void { if (!this.hinted.has(id)) { this.hinted.add(id); this.ui.hint(html, dur); } }

  private wireEvents(): void {
    const { events, ui } = this;
    this.input.bindAutosave(() => (!this.duel && (this.state === 'playing' || this.state === 'paused' || this.state === 'cultivate' || this.state === 'talk' || this.state === 'boon') ? this.snapshot() : null));
    this.input.onLockLost = () => { this.lockLostAt = performance.now(); if (!this.auto.on) this.pause(); };
    this.input.onUiAction = (a) => {
      if (ui.map.shown) { if (a === 'map' || a === 'pause') this.closeMap(); return; }
      if (a === 'map') { this.openMap(); return; }
      if (ui.social.shown) { if (a === 'pause') ui.social.hide(); return; }
      if (a === 'cultivate') { if (this.state === 'cultivate') this.closeCultivate(); else this.openCultivate(); return; }
      if (a === 'chat') { if (this.town && this.state === 'playing') { this.ui.town.openChat(); } return; }
      if (this.state === 'boon' || this.state === 'spoils') return;
      if (this.state === 'talk') { if (a === 'pause') { this.ui.town.close(); this.ui.folk.close(); } return; }
      if (a === 'cheat') { if (this.state === 'playing') this.pause(); if (this.state === 'paused' || this.state === 'title') ui.openCheat(); return; }
      // Vài trình duyệt gửi cả phím Esc lẫn sự kiện mất khóa chuột: bỏ qua phím ngay sau đó
      if (performance.now() - this.lockLostAt < 300) return;
      if (ui.closeCheat()) return;
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'cultivate') this.closeCultivate();
      else if (this.state === 'avatar') void this.closeAvatar();
      else if (this.state === 'title' && ui.helpOpen) ui.hidePause();
    };
    this.world.onThunder = (d) => { const wait = d * 6; setTimeout(() => { if (this.state !== 'paused') this.audio.play('thunder', Math.max(0.12, 0.62 - d / 420)); }, wait); };
    events.on('damage', (d) => ui.damage(d));
    events.on('skill', (s) => { if (s.id !== 'dash') ui.callout(s.name, s.id === 'boss'); else ui.callout(s.name, false); });
    events.on('danger', ({ actor }) => { ui.danger(actor); if (this.player.realm >= REALM.sense) this.engine.slowMotion(POWER.sense.time, POWER.sense.scale); this.hint('danger', `<b>NGUY</b> là đòn không thể đỡ hay gạt. Nhấn ${K('Shift')} để né khi địch lao tới.`); });
    events.on('notice', (n) => ui.notice(n.text, n.tone));
    events.on('stones', () => { ui.bumpStones(); if (!this.player.skills.has('wave') && this.player.stones >= SKILLS.wave.cost) this.hint('cultivate', `Đã đủ Linh Thạch để lĩnh ngộ ${this.player.arms.wave.name}. Nhấn ${K('C')} khi ngoài trận để tu luyện.`, 12); });
    events.on('parry', () => { this.progress.parries++; });
    events.on('enemyBroken', () => this.hint('broken', `Địch đã gãy thế! Áp sát rồi nhấn ${K('Chuột trái')} để tung <b>Phá Thế</b>.`));
    events.on('enemyDied', ({ enemy }) => {
      this.cave?.fell(enemy);
      this.progress.kills++;
      if (!this.duel) {
        const r = this.player.do({ t: 'kill', k: enemy.kind, ...(this.tower ? { f: this.tower.floor.n } : this.cave ? { c: this.cave.meta.g } : {}) });
        if (r.ok) enemy.stoneReward = r.stones ?? 0;
        if (r.item) ui.notice(`Nhặt được ${itemName(r.item)}, ${TIERS[r.item.tier].name.toLowerCase()}`, 'gold');
      }
      const f = this.player.mods.feast, q = this.player;
      if (f && q.alive) { q.hp = Math.min(q.maxHp, q.hp + q.maxHp * f); q.mp = Math.min(q.maxMp, q.mp + q.maxMp * f); }
      if (enemy.def.boss) { this.engine.slowMotion(1.6, 0.25); this.cam.kick(-10); }
      if (enemy === this.lockTarget) this.retarget();
      if (enemy.kind === 'bloodSwordLord' && !this.tower && !this.cave) this.finale();
    });
    events.on('level', ({ level }) => {
      const p = this.player;
      this.vfx.aura(p.pos, JADE, 40, 1.8, true); this.spells.pillar(p.pos.x, p.pos.y, p.pos.z, 1.2, 7, JADE, 0.8); this.audio.play('breakthrough', 0.45);
      ui.levelUp(level, phaseName({ realm: p.realm, tu: p.hold.tu }));
      if (level % 10 === 0 && p.realm < REALMS.length - 1) this.hint('ripe', `Cấp ${level}, tu vi đã đầy. Đủ căn cơ và Linh Thạch thì nhấn ${K('C')} để <b>đột phá ${REALMS[p.realm + 1].name}</b>.`, 14);
      else if (level === 2) this.hint('insight', `Mỗi cấp cho một điểm ngộ tính. Nhấn ${K('C')} khi ngoài trận để <b>luyện chiêu</b> mạnh hơn.`, 12);
    });
    events.on('quest', () => { ui.notice('Nhiệm vụ hoàn thành, mở bảng tu luyện để nhận thưởng', 'gold'); this.audio.play('upgrade', 0.6); });
    events.on('phase2', () => { this.audio.setMode('boss2'); ui.callout('Huyết Nguyệt Giáng Thế', true); });
    events.on('playerDied', () => { if (this.duel) { this.duel.died(); return; } if (this.cave) { this.cave.died(); this.progress.deaths++; this.audio.play('gong', 0.5); return; } if (this.state !== 'playing') return; this.state = 'dead'; this.timer = 2.1; this.input.active = false; this.ui.releaseTouch(); this.progress.deaths++; this.audio.setMode('silent'); this.audio.play('gong', 0.7); this.save(); });
    this.encounters.onEngaged = (e) => this.onEngaged(e);
    this.encounters.onCleared = (e) => this.onCleared(e);
  }
  private onEngaged(e: Encounter): void {
    if (e.boss) { this.audio.play('gong'); const b = this.encounters.boss; if (b) { this.ui.areaBanner(b.def.name, b.def.title ?? '', true); this.ui.objective(`Đánh bại ${b.def.name}`); this.lockTarget = b; } this.save(); }
    if (e.id === 'bamboo:0') this.hint('guard', `Giữ ${K('Chuột phải')} để đỡ. Nhấn đúng lúc kiếm chạm để <b>gạt</b> và làm địch vỡ thế.<br>${K('Tab')} khóa mục tiêu.`, 14);
    if (e.id === 'bamboo:2' || e.id === 'temple:0') this.hint('moves', `Kết hợp hướng để ra biến chiêu: ${K('S')} ${K('Q')} ${moveText(this.player.arms, 'waveBack').name}, ${K('W')} ${K('Q')} ${moveText(this.player.arms, 'waveFwd').name}, ${K('A')} ${K('Q')} ${moveText(this.player.arms, 'waveSide').name}.<br>Nhấn ${K('Space')} giữa lúc đánh để bay lên, rồi ${K('Chuột trái')} đánh bổ xuống. Xem đủ ở bảng Tạm Dừng.`, 16);
    if (e.id === 'bamboo:1') this.hint('element', `Mỗi kẻ địch mang một hệ, ghi cạnh thanh máu. Nhấn ${K('G')} để đổi sang hệ khắc nó, sát thương tăng một nửa. Nút sáng lên là đang chưa khắc.<br>Kim khắc Mộc, Mộc khắc Thổ, Thổ khắc Thủy, Thủy khắc Hỏa, Hỏa khắc Kim.`, 16);
  }
  private onCleared(e: Encounter): void {
    if (this.cave) { this.vfx.aura(this.player.pos, JADE, 30, 1.2, true); this.audio.play('upgrade', 0.7); if (this.encounters.remaining) this.ui.notice('Sát khí đã tan, đi tiếp', 'gold'); return; }
    if (!this.progress.cleared.includes(e.id)) this.progress.cleared.push(e.id);
    this.updatePortal();
    this.save();
    if (e.id === 'huashan:1') return;
    if (e.id === TOWER.gateKeeper) this.hint('towerOpen', '<b>Vạn Ma Tháp</b> đã mở ở màn hình chính: vượt tầng để luyện kiếm và kiếm thêm Linh Thạch.', 12);
    if (this.player.hp < this.player.maxHp * 0.8 || this.player.mp < this.player.maxMp * 0.5) this.hint('zen', `Hết trận rồi, nhấn ${K('T')} để ngồi thiền: thân bay lơ lửng, hồi máu và nội lực. Di chuyển là dừng.`, 12);
    const open = this.world.area.portal?.active;
    this.ui.notice(open ? 'Cổng dịch chuyển đã thức tỉnh' : 'Sát khí đã tan', 'gold');
    if (open) { this.audio.play('portal', 0.7); this.boardT = 2.4; }
  }
  private finale(): void {
    this.setAuto(false);
    this.state = 'ending';
    this.timer = 6;
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    this.player.invuln = 99;
    this.world.setBloodMoon(false);
    this.audio.setMode('victory');
    this.audio.play('gong');
    this.progress.finished = true;
  }

  // ───────────── Lock-on ─────────────
  private lockCandidates(): Enemy[] {
    return this.enemies.filter((e) => e.alive && e.stealth < 0.5 && e.distTo(this.player.pos) < 24)
      .sort((a, b) => this.lockScore(a) - this.lockScore(b));
  }
  private lockScore(e: Enemy): number { return this.player.distTo(e.pos) + Math.abs(wrapAngle(this.player.yawTo(e.pos) - this.cam.yaw)) * 7; }
  private retarget(): void {
    const c = this.lockCandidates().filter((e) => e.alerted && this.player.distTo(e.pos) < 14);
    this.lockTarget = c[0] ?? null;
  }
  private updateLock(): void {
    // Tắt treo máy bằng phím thì cầm lại chuột luôn, nếu không camera đứng im cho tới khi nhấp
    if (this.input.consume('auto')) { const off = this.auto.on; this.setAuto(!off); if (off && !TOUCH) this.input.requestLock(); }
    if (this.input.consume('lock')) {
      if (this.lockTarget) { this.lockTarget = null; this.freeLook = true; }
      else {
        this.lockTarget = this.lockCandidates()[0] ?? null;
        if (!this.lockTarget) this.cam.behind(this.player.yaw); else this.cam.resume();
      }
      this.audio.play('ui', 0.6);
    }
    if (this.input.consume('behind') && !this.lockTarget) this.cam.behind(this.player.yaw);
    if (this.input.consume('targetNext') && this.lockTarget) {
      // Cú vẩy đổi mục tiêu cũng là một cú vuốt: bỏ phần quán tính của nó
      this.input.stopLook(); this.cam.resume();
      const c = this.lockCandidates().filter((e) => e !== this.lockTarget);
      if (c.length) this.lockTarget = c.sort((a, b) => wrapAngle(this.player.yawTo(a.pos) - this.cam.yaw) - wrapAngle(this.player.yawTo(b.pos) - this.cam.yaw))[0];
    }
    // Màn cảm ứng khó vừa đánh vừa xoay camera nên tự khóa địch, trừ khi người chơi đã chủ động bỏ khóa trong trận này
    if (TOUCH) { if (!this.inCombat) this.freeLook = false; else if (!this.lockTarget && !this.freeLook) this.retarget(); }
    const t = this.lockTarget;
    if (t && (!t.alive || t.distTo(this.player.pos) > 30)) this.retarget();
  }
  get inCombat(): boolean { if (this.tower) return !this.tower.resting; if (this.duel) return this.enemies.some((e) => e.alive && e.distTo(this.player.pos) < 32); return this.encounters.engaged && this.enemies.some((e) => e.alive && e.alerted && e.distTo(this.player.pos) < 32); }

  spawnEnemy(kind: EnemyKind, x: number, z: number): Enemy {
    const e = createEnemy(this, kind);
    e.place(x, z, Math.atan2(this.player.pos.x - x, this.player.pos.z - z));
    this.enemies.push(e);
    this.cave?.enlist(e);
    return e;
  }
  sound(name: Sfx, at?: THREE.Vector3, vol = 1, variant = 0): void {
    const d = at ? this.player.distTo(at) : 0;
    this.audio.play(name, vol / (1 + (d * d) / 130), variant);
  }

  // ───────────── Vòng lặp ─────────────
  private fixed(dt: number): void {
    if (this.state === 'avatar') { this.player.savePrev(); this.player.poseRig(dt); return; }
    if (this.state === 'title' || this.state === 'loading' || this.state === 'victory') return;
    this.auto.update(dt); this.autoBoard(dt);
    this.player.savePrev();
    for (const e of this.enemies) e.savePrev();
    this.duel?.update(dt);
    this.town?.update(dt);
    this.estate?.update(dt);
    this.cave?.update(dt);
    this.folk.update(dt);
    this.updateLock();
    this.player.update(dt);
    for (const e of [...this.enemies]) e.update(dt * this.skills.arts.slowOf(e));
    this.separate();
    this.duel?.hold();
    this.player.poseRig(dt);
    for (const e of this.enemies) e.poseRig(dt * this.skills.arts.slowOf(e));
    this.combat.update();
    this.projectiles.update(dt);
    this.skills.update(dt);
    this.swordDrops.update(dt);
    this.spells.tick(dt);
    this.stones.update(dt);
    if (this.tower) { if (this.state === 'playing' && this.player.alive && !this.skills.arts.inTrial) this.tower.update(dt); if (this.boonWait > 0 && (this.boonWait -= dt) <= 0) this.offerBoon(this.boonBoss); }
    else if (this.state !== 'dead') this.encounters.update();
    this.input.tick(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].gone) { this.enemies[i].dispose(); this.enemies.splice(i, 1); }
    if (this.state === 'playing') this.interact();
    if (this.state === 'playing' && this.boardT > 0 && !this.cave && !this.tower && !this.town && !this.duel && !this.inCombat && this.player.alive && (this.boardT -= dt) <= 0) this.showBoard();
    if (this.state === 'cultivate') { this.player.sitting(dt); if (this.player.hurtT > 0) this.closeCultivate(); }
  }
  /** Tách các nhân vật chồng lên nhau, luôn qua hệ va chạm nên không đẩy ai vào tường. */
  private separate(): void {
    const all = [this.player, ...this.enemies].filter((a) => a.alive);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a === this.player && this.skills.dashing) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.radius + b.radius;
      if (d >= min || Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
      const k = (min - d) * 0.5, nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      const heavy = b.team === 'enemy' && (b as Enemy).def.boss;
      if (b.remote) { if (a === this.player) a.moveBy(-nx * k * 2, -nz * k * 2); continue; }
      a.moveBy(-nx * k * (heavy ? 1.7 : 1), -nz * k * (heavy ? 1.7 : 1));
      if (!heavy) b.moveBy(nx * k, nz * k);
    }
  }
  private interact(): void {
    const { portal, shrine, portalTo } = this.world.area, p = this.player;
    if (!p.alive || this.duel) return;
    if (this.town) {
      const s = this.town.near();
      if (this.input.peek('interact') && this.ui.town.takeInvite()) { this.input.consume('interact'); return; }
      const elder = s?.kind === 'elder' ? npcNamed(s.name) : null;
      if (elder) { this.ui.prompt(`${K('F')} Nói chuyện với <span></span>`, elder.name); if (this.input.consume('interact')) this.ui.folk.open(elder, p); return; }
      if (s) { this.ui.prompt(`${K('F')} Xem thẻ của <span></span>`, s.name); if (this.input.consume('interact')) { this.ui.town.openCard(s); } return; }
      const spot = this.estate?.near(), offer = spot && this.estate?.offer(spot);
      if (offer) { this.ui.prompt(offer.act ? `${K('F')} <span></span>` : '<span></span>', offer.text); if (this.input.consume('interact')) offer.act?.(); return; }
      if (shrine && p.distTo(new THREE.Vector3(shrine.x, 0, shrine.z)) < 2.5) { this.ui.prompt(`${K('F')} Đả tọa tu luyện`); if (this.input.consume('interact')) this.openCultivate(); return; }
      this.ui.prompt(null);
      return;
    }
    const friend = this.inCombat || this.tower ? null : this.folk.near();
    if (friend) { this.ui.prompt(`${K('F')} Nói chuyện với <span></span>`, friend.name); if (this.input.consume('interact')) { this.ui.folk.open(friend, p); return; } }
    if (this.cave) { const c = this.cave, s = this.encounters.states(), i = s.filter((v) => v === 2).length; this.ui.objective(c.phase !== 'play' ? c.def.name : c.def.raid || c.def.war ? `${c.def.name}: ${Math.round(c.points)} điểm, còn ${clock(RAID.limit - c.clock)}${this.raidHp && c.def.raid ? `. Máu chung ${Math.ceil(this.raidHp.hp)}/${this.raidHp.max}` : ''}` : `${c.def.name}${c.def.story ? '' : ` bậc ${c.meta.g}`}, trận ${Math.min(s.length, i + 1)}/${s.length}${c.grit ? `. Khổ luyện ${c.grit}/${GRIT.max}` : ''}`); if (!friend) this.ui.prompt(null); return; }
    if (this.tower) {
      const t = this.tower;
      this.ui.objective(t.resting ? `Nghỉ trước tầng ${t.floor.n}` : `Tầng ${t.floor.n}, còn ${t.left} địch`);
      this.ui.prompt(t.resting ? `${K('F')} Lên tầng ${t.floor.n} ngay (${t.secondsLeft})` : null);
      if (t.resting && this.input.consume('interact')) t.skipRest();
      return;
    }
    if (friend) return;
    if (portal?.active && portalTo && p.distTo(new THREE.Vector3(portal.x, 0, portal.z)) < 2.8) {
      this.ui.prompt(`${K('F')} Bước sang ${AREA_NAMES[portalTo]}`);
      if (this.input.consume('interact')) { this.audio.play('portal'); this.ui.prompt(null); void this.enterArea(portalTo); }
    } else if (shrine && !this.inCombat && p.distTo(new THREE.Vector3(shrine.x, 0, shrine.z)) < 2.5) {
      this.ui.prompt(`${K('F')} ${TOUCH ? 'Đả tọa tu luyện' : 'Đả tọa: hồi phục, lưu và tu luyện'}`);
      if (this.input.consume('interact')) this.rest();
    } else this.ui.prompt(null);
  }

  private frame(dt: number, alpha: number): void {
    this.ledger.tick(dt);
    const paused = this.state === 'paused', wdt = paused ? 0 : dt, cam = this.engine.camera;
    if (this.state === 'title' || (this.state === 'loading' && this.world.area.id === 'title')) {
      this.titleAngle += dt * 0.075;
      const a = this.titleAngle, r = 5.6;
      cam.position.set(Math.sin(a) * r, 1.7 + Math.sin(a * 0.7) * 0.5, Math.cos(a) * r);
      // Dời điểm nhìn sang trái để thanh kiếm nằm nửa phải, chừa chỗ cho menu
      cam.lookAt(-Math.cos(a) * 1.7, 1.55, Math.sin(a) * 1.7);
      if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
      this.world.update(dt, ORIGIN, cam.position);
      this.engine.focusShadow(0, 0, 0);
    } else if (this.state === 'avatar') {
      this.flushAvatar();
      const v = this.avatarView, p = this.player;
      v.k = damp(v.k, v.close ? 1 : 0, 6, dt); v.side = damp(v.side, v.hero ? 0 : 1, 6, dt);
      p.yaw = p.prevYaw = AVATAR_SPOT.yaw + v.yaw;
      p.interpolate(1, dt);
      // Máy quay chân dung: cận mặt khi nặn mặt, lùi toàn thân khi chọn y phục. Nhân vật nằm nửa phải, bảng chỉnh ở nửa trái
      // Cầm dọc thì bảng chiếm phần dưới, nên lùi thêm (full) để thấy đủ từ đầu tới chân ở phần trên
      const tall = cam.aspect < 1, wide = tall ? Math.max(cam.aspect, 0.42 + 0.1 * (1 - v.k)) : Math.min(1, cam.aspect / 1.6), full = tall ? v.side * (1 - v.k) : 0, d = ((4.1 - 2.95 * v.k + (1 - v.side) * 0.75) / wide) * (1 + 0.28 * full), y = 0.98 + 0.63 * v.k - (tall ? d * (0.125 - 0.055 * full) : 0) - (1 - v.side) * 0.1, side = tall ? 0 : 0.24 * d * wide * v.side, s = Math.sin(AVATAR_SPOT.yaw), c = Math.cos(AVATAR_SPOT.yaw);
      cam.position.set(p.pos.x + s * d - c * side, p.pos.y + y + 0.04, p.pos.z + c * d + s * side);
      cam.lookAt(p.pos.x - c * side, p.pos.y + y, p.pos.z + s * side);
      if (cam.fov !== 30) { cam.fov = 30; cam.updateProjectionMatrix(); }
      this.world.update(dt, p.pos, cam.position);
      this.engine.focusShadow(p.pos.x, p.pos.y, p.pos.z);
    } else {
      this.player.interpolate(alpha, wdt);
      for (const e of this.enemies) e.interpolate(alpha, wdt);
      this.town?.render(alpha, wdt);
      this.cave?.render(alpha, wdt);
      this.folk.render(alpha, wdt);
      this.showFolk(dt);
      this.projectiles.interpolate(alpha);
      this.stones.render(this.engine.simTime);
      if (this.state === 'playing') { const l = this.input.takeLook(dt); this.cam.look(l.x, l.y); this.zoom(this.input.takeZoom()); this.progress.playTime += dt; this.input.tickAutosave(dt); }
      // Treo máy mà không khóa ai thì camera nhìn theo địch đang bị đánh
      const t = this.lockTarget, f = this.auto.foe, eye = t ?? (this.state === 'playing' && f?.alive && this.enemies.includes(f) ? f : null);
      if (eye) { this.camLock.pos.copy(eye.renderPos); this.camLock.height = eye.height; }
      this.cam.distance = damp(this.cam.distance, this.state === 'ending' ? 3.6 : this.boss ? 9.4 : 8.6, 2, wdt);
      if (this.state === 'ending' || this.state === 'victory') this.cam.yaw += dt * 0.16;
      if (!paused) this.cam.update(dt, this.player.focus, eye ? this.camLock : null, this.collision, this.ride());
      const seen = this.town ? this.ui.town.viewing : null;
      if (this.town && this.player.rig.root.visible === !!seen) this.player.rig.setVisible(!seen);
      if (seen) this.portrait(seen);
      const p = this.player.renderPos;
      this.world.update(wdt, p, cam.position);
      this.engine.focusShadow(p.x, p.y, p.z);
      this.vfx.update(wdt);
      this.spells.update(wdt, cam);
      this.ui.update(wdt, this.player, this.skills, this.enemies, t, this.boss, cam);
      if (this.town) { this.town.flush(dt); this.ui.town.update(this.town, cam, p); }
      if (this.cave) { this.cave.flush(dt); this.showParty(dt); if ((this.cave.def.raid || this.cave.def.war) && this.cave.phase === 'play' && (this.raidT += dt) > RAID.beat) { this.raidT = 0; if (this.cave.points > 0) void (this.cave.def.war ? this.tellWar(this.cave) : this.tellRaid(this.cave)); } }
      if (this.duel) { this.duel.flush(dt); this.tickDial(dt, this.duel); if ((this.rankT -= dt) <= 0) { this.rankT = 0.4; this.ui.ranks(this.duel.ranks()); if (this.duel.bout && !this.duel.verdict && this.duel.foes.size) this.ui.objective(`Đấu trường: hạ ${DUEL.goal} lần, còn ${clock(DUEL.limit - this.duel.clock)}`); } }
      this.updateMusic();
      // Thiên Yêu vừa hiện trong lúc đang chơi thì báo một tiếng
      if ((this.bellT -= dt) <= 0) { this.bellT = 5; const open = raidOpen(this.ledger.now()); if (open && this.raidWas === false && this.ledger.on && !this.duel && !this.cave) this.ui.notice('Thiên Yêu vừa giáng thế! Vào Tranh Hạng ở màn hình chính để săn.', 'gold'); this.raidWas = open; }
      this.tickTimer(dt); this.trackMap();
    }
    this.world.sky.mesh.position.copy(cam.position);
  }
  /** Hướng người chơi đang tự chạy, để camera về sau lưng. Đang ra đòn hoặc tay lái tự động đang cầm thì không. */
  private ride(): Ride | null {
    const p = this.player, { f, r } = this.input.hands;
    if (this.state !== 'playing' || !p.alive || p.attack || !(f || r)) return null;
    let foe: Enemy | null = null, d = 12;
    for (const e of this.enemies) { const k = p.distTo(e.pos); if (e.alive && e.alerted && k < d) { d = k; foe = e; } }
    return { f, r, foe: foe?.pos ?? null };
  }
  /** Máy quay đứng trước mặt người đang xem thẻ, để nhân vật nằm nửa trái và thẻ ở nửa phải. */
  private portrait(s: Soul): void {
    const cam = this.engine.camera, f = s.foe, yaw = f.rig.root.rotation.y + 0.25, h = Town.head(s, new THREE.Vector3()), low = h.y - f.renderPos.y < 1.7, d = low ? 3 : 4, side = 0.32 * d * Math.min(1, cam.aspect / 1.6), sx = Math.sin(yaw), cz = Math.cos(yaw), y = h.y - (low ? 0.62 : 1.02);
    cam.position.set(h.x + sx * d + cz * side, y + 0.25, h.z + cz * d - sx * side);
    cam.lookAt(h.x + cz * side, y, h.z - sx * side);
    if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
  }
  private updateMusic(): void {
    if (this.duel) return;
    if (this.state !== 'playing' && this.state !== 'cultivate') return;
    const b = this.boss;
    if (b) { if (this.audio.currentMode !== 'boss2') this.audio.setMode('boss'); }
    else this.audio.setMode(this.inCombat ? 'combat' : 'explore');
    this.audio.setWind(this.world.area.lighting.wind);
  }
  private tickTimer(dt: number): void { if (this.timer > 0 && (this.timer -= dt) <= 0) this.onTimer(); }
  /** Một nhịp ở phía sau khi tab ẩn: mọi thứ trừ việc vẽ. */
  behind(dt: number): void { this.engine.idle(dt); this.ledger.tick(dt); this.tickTimer(dt); }
  private onTimer(): void {
    if (this.state === 'dead') { this.input.releaseLock();
      const t = this.tower;
      if (t) { this.stones.collectAll(); this.save(); this.ui.showTowerEnd({ fell: t.floor.n, best: this.progress.tower, earned: Math.max(0, this.player.stones - this.towerPurse), next: startFloor(this.progress.tower) }); }
      else this.ui.showDeath();
    }
    else if (this.state === 'ending') {
      this.stones.collectAll();
      this.save();
      this.state = 'victory';
      this.input.releaseLock();
      this.ui.showHud(false);
      this.ui.showVictory(this.progress, this.onward().act);
    }
  }
}
/** Phòng riêng thì nhắc mã để rủ bạn, phòng chung thì chỉ nhắc luật. */
const link = (asked: string, room: string): string => (asked ? `Mã phòng: ${room.toUpperCase()}` : 'Tỷ thí tự do, ngã xuống sẽ hồi sinh');
/** Tháp dùng lại võ đài Hoa Sơn. */
const TOWER_AREA = 'huashan' as const;
const ORIGIN = new THREE.Vector3();
const NEAR_FADE = 2.6;
/** Chỗ đứng khi tạo dung mạo, ngay trong cảnh màn hình chính. */
const AVATAR_SPOT = { x: 0, z: 0, yaw: 0 };
