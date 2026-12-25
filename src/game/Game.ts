import * as THREE from 'three';
import { CHEAT, POWER, REALM, REALMS, SKILLS } from '../core/balance';
import { EventBus } from '../core/EventBus';
import { damp, wrapAngle } from '../core/math';
import type { AreaId, EnemyKind, SkillId, UpgradeId } from '../core/types';
import { CombatSystem } from '../combat/CombatSystem';
import { Projectiles } from '../combat/Projectiles';
import { SkillSystem } from '../combat/SkillSystem';
import { AudioSynth, type Sfx } from '../engine/AudioSynth';
import { CameraRig } from '../engine/CameraRig';
import { GameEngine } from '../engine/GameEngine';
import { PATHS, TALENTS, TRIAL, type TalentId } from '../core/build';
import type { Setup } from '../ui/AvatarPanel';
import { goFullscreen, keyName, TOUCH } from '../engine/device';
import { showFps } from '../ui/fpsMeter';
import { InputManager } from '../engine/InputManager';
import { newProgress, type Progress, type Settings } from '../engine/SaveStore';
import { defaultAvatar, type Avatar } from '../entities/Avatar';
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
import type { GameContext, GameEvents } from './context';
import { Encounters } from './Encounters';
import { Duel, DUEL_AREA, duelProgress } from './Duel';
import { PK } from '../net/wire';

export type GameState = 'loading' | 'title' | 'avatar' | 'playing' | 'paused' | 'cultivate' | 'dead' | 'ending' | 'victory';
const AREA_NAMES: Record<AreaId, string> = { bamboo: 'Rừng Trúc Thanh Phong', temple: 'Cổ Tự Hoang Phế', huashan: 'Đỉnh Hoa Sơn' };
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
  private rankT = 0;
  state: GameState = 'loading';
  readonly ui: UIManager;
  private readonly encounters: Encounters;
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
      continueGame: () => { if (this.state === 'title') this.begin(this.input.loadProgress() ?? newProgress()); },
      newJourney: () => { if (this.state === 'victory') this.begin({ ...this.snapshot(), area: 'bamboo', cleared: [], finished: false, cycle: this.progress.cycle + 1 }); },
      resume: () => this.resume(), toTitle: () => void this.toTitle(), respawn: () => void this.respawn(),
      closeCultivate: () => this.closeCultivate(), buy: (id) => this.buy(id), learn: (id) => this.learn(id), breakthrough: () => this.breakthrough(), talent: (id) => this.talent(id), pill: () => { if (this.player.buyPill()) { this.audio.play('upgrade'); this.ui.renderCultivate(this.player); this.save(); } },
      touch: { press: (a) => this.input.active && this.input.press(a), setStick: (f, r, s) => this.input.setStick(f, r, s), setTouch: (h, on) => this.input.setTouch(h, on), addLook: (x, y) => this.input.addLook(x, y), ui: (a) => this.input.onUiAction(a) },
      cheat: (code) => this.cheat(code), duel: (room, name) => this.openDuel(room, name),
      settings: (s) => this.applySettings(s), click: () => { this.audio.unlock(); this.audio.play('ui'); },
    }, this.settings);
    this.applySettings(this.settings);
    this.wireEvents();
    for (const k of ['pointerdown', 'touchend'] as const) window.addEventListener(k, () => this.audio.unlock());
    UPRIGHT?.addEventListener('change', () => this.turned());
    // Có cuộc gọi hay chuyển ứng dụng thì tự tạm dừng
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); if (this.duel) this.watchHidden(); });
    window.addEventListener('keydown', () => this.audio.unlock());
  }
  get cycle(): number { return this.progress.cycle; }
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
    if (this.state === 'loading' || this.state === 'title') return;
    this.state = 'loading';
    this.engine.paused = false;
    this.input.active = false;
    this.ui.releaseTouch();
    await this.fadeOut();
    this.clearArea(); // nhặt nốt Linh Thạch còn trên đất rồi mới lưu
    if (this.duel) { const d = this.duel; void d.stop(); this.ui.ranks(null); this.engine.steady = false; }
    this.save();
    this.duel = null;
    this.ui.hideScreens();
    this.world.load('title');
    await this.engine.warmUp();
    this.enterTitle();
    if (why) this.ui.openDuel(why);
  }
  // ───────────── Tỷ thí qua mạng ─────────────
  /** Vào võ đài. Bản lưu chỉ được đọc, không ghi trong suốt trận. Trả về câu báo lỗi nếu không vào được. */
  private async openDuel(room: string, name: string): Promise<string | null> {
    if (this.state !== 'title') return null;
    this.state = 'loading';
    const p = duelProgress(this.input.loadProgress(), name);
    let duel: Duel;
    try {
      const { Link } = await import('../net/link'), link = await Link.join(room, name, JSON.stringify(p.avatar));
      await this.fadeOut('Võ Đài Hoa Sơn');
      this.progress = p;
      this.player.loadFrom(p);
      duel = this.duel = new Duel(this, link, name);
    } catch (e) {
      this.state = 'title';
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
    this.ui.objective(link(room, duel.link.room));
    await this.engine.warmUp();
    if (this.duel !== duel) return null;
    if (lost) { this.state = 'playing'; void this.toTitle('Mất kết nối với võ đài'); return null; }
    this.ui.showHud(true);
    this.ui.setFade(false);
    this.ui.areaBanner('Võ Đài Hoa Sơn', 'Lấy võ kết bạn');
    this.audio.setMode('combat');
    this.play();
    if (document.hidden) { this.pause(); this.watchHidden(); }
    return null;
  }
  private hiddenAt = 0;
  /** Ẩn tab quá lâu thì nhường chỗ, tránh đứng im bất tử trong võ đài. */
  private watchHidden(): void {
    this.hiddenAt = document.hidden ? performance.now() : 0;
    if (document.hidden) setTimeout(() => { if (this.duel && this.hiddenAt && performance.now() - this.hiddenAt > PK.hiddenKick - 200) void this.toTitle('Rời võ đài vì vắng mặt quá lâu'); }, PK.hiddenKick);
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
    this.avatarView.k = this.avatarView.side = choose ? 0 : 1;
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
    const born = setup ? { ...setup, seed: 1 + Math.floor(Math.random() * 999999) } : {}, gift = setup && PATHS[setup.path].gift;
    const grow = (p: Progress): Progress => ({ ...p, ...born, avatar: a, skills: gift && !p.skills.includes(gift) ? [...p.skills, gift] : p.skills });
    if (this.avatarNew) { this.pendingAvatar = null; U.uNear.value = NEAR_FADE; this.begin(grow(newProgress())); return; }
    const save = this.input.loadProgress();
    if (save) this.input.saveProgress(grow(save));
    void this.closeAvatar();
  }
  private begin(p: Progress): void {
    // Bản lưu đã thắng game: đi tiếp từ khu vực cuối với Boss hồi sinh
    if (p.finished) p = { ...p, finished: false, cleared: p.cleared.filter((c) => c !== 'huashan:1') };
    this.progress = p;
    this.player.loadFrom(p);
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
    this.state = 'loading';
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
    const s = this.world.area.spawn;
    this.player.place(s.x, s.z, s.yaw);
    this.player.interpolate(1, 0);
    this.cam.snap(this.player.pos.x, this.player.pos.y, this.player.pos.z, s.yaw);
  }
  private play(): void {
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
    this.spawnPlayer();
    this.encounters.setup(this.world.area.encounters, new Set(this.progress.cleared));
    this.updatePortal();
    this.ui.setFade(false);
    this.play();
  }
  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    // Trong võ đài thời gian không dừng cho riêng ai
    this.engine.paused = !this.duel;
    this.input.active = false;
    this.ui.releaseTouch();
    this.input.clear();
    this.input.releaseLock();
    this.audio.duck(true);
    this.save();
    this.ui.showPause('pause');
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
    this.ui.openCultivate(this.player);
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
    if (code.trim().toLowerCase() !== CHEAT.code) return { ok: false, text: 'Mật lệnh không đúng' };
    if (this.state === 'title') {
      const save = this.input.loadProgress();
      if (!save) return { ok: false, text: 'Hãy bắt đầu hành tẩu trước rồi nhập lại' };
      this.input.saveProgress({ ...save, stones: CHEAT.stones });
    } else { this.player.stones = CHEAT.stones; this.save(); }
    this.audio.play('upgrade');
    return { ok: true, text: `Đã nhận đủ ${CHEAT.stones} Linh Thạch` };
  }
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
    this.ui.notice(`Lĩnh ngộ ${SKILLS[id].name}, nhấn ${SKILLS[id].key} để thi triển`, 'gold');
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
    this.player.build.pills = 0;
    this.closeCultivate();
    this.skills.arts.tribulation(next.tribulation, pills, (ok) => {
      const p = this.player;
      if (ok) { this.ascend(); this.hint('talent', `Cảnh giới mới mở ra một lần <b>ngộ đạo</b>: vào ${K('C')} để chọn thiên phú.`, 9); return; }
      const lost = Math.round(next.cost * TRIAL.lose);
      p.stones = Math.max(0, p.stones - lost);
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
    if (this.player.realm === REALM.rebirth) this.hint('dharma', `Nguyên Anh đã thành: nhấn ${K('N')} để triệu <b>Pháp Tướng</b>.`, 12);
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
    return { ...this.progress, stones: p.stones, realm: p.realm, upgrades: { ...p.upgrades }, skills: [...p.skills], ...p.build, roots: { ...p.build.roots }, talents: [...p.build.talents] };
  }
  private save(): void { if (this.state !== 'title' && !this.duel) { this.progress = this.snapshot(); this.input.saveProgress(this.progress); } }
  private updatePortal(): void {
    const a = this.world.area, open = a.encounters.every((e) => this.progress.cleared.includes(e.id));
    if (a.portal) a.portal.active = open;
    const next = this.encounters.next;
    this.ui.objective(open && a.portal ? 'Bước qua cổng dịch chuyển' : next?.boss ? (a.id === 'huashan' ? 'Quyết chiến Huyết Ma Kiếm Tôn' : 'Đánh bại Thiết Chưởng Hộ Pháp') : a.id === 'bamboo' ? 'Quét sạch sơn tặc trong rừng trúc' : a.id === 'temple' ? 'Tiến lên đại điện cổ tự' : 'Theo đường sống núi lên võ đài');
  }
  private applySettings(s: Settings): void {
    const changed = s.quality !== this.settings.quality || this.state === 'loading';
    this.settings = s;
    this.input.sensitivity = s.sensitivity;
    this.audio.setVolumes(s);
    if (changed) this.engine.setQuality(s.quality);
    this.input.saveSettings(s);
  }
  private hint(id: string, html: string, dur?: number): void { if (!this.hinted.has(id)) { this.hinted.add(id); this.ui.hint(html, dur); } }

  private wireEvents(): void {
    const { events, ui } = this;
    this.input.bindAutosave(() => (!this.duel && (this.state === 'playing' || this.state === 'paused' || this.state === 'cultivate') ? this.snapshot() : null));
    this.input.onLockLost = () => { this.lockLostAt = performance.now(); this.pause(); };
    this.input.onUiAction = (a) => {
      if (a === 'cultivate') { if (this.state === 'cultivate') this.closeCultivate(); else this.openCultivate(); return; }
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
    events.on('stones', () => { ui.bumpStones(); if (!this.player.skills.has('wave') && this.player.stones >= SKILLS.wave.cost) this.hint('cultivate', `Đã đủ Linh Thạch để lĩnh ngộ ${SKILLS.wave.name}. Nhấn ${K('C')} khi ngoài trận để tu luyện.`, 12); });
    events.on('parry', () => { this.progress.parries++; });
    events.on('enemyBroken', () => this.hint('broken', `Địch đã gãy thế! Áp sát rồi nhấn ${K('Chuột trái')} để tung <b>Phá Thế</b>.`));
    events.on('enemyDied', ({ enemy }) => {
      this.progress.kills++;
      const f = this.player.mods.feast, q = this.player;
      if (f && q.alive) { q.hp = Math.min(q.maxHp, q.hp + q.maxHp * f); q.mp = Math.min(q.maxMp, q.mp + q.maxMp * f); }
      if (enemy.def.boss) { this.engine.slowMotion(1.6, 0.25); this.cam.kick(-10); }
      if (enemy === this.lockTarget) this.retarget();
      if (enemy.kind === 'bloodSwordLord') this.finale();
    });
    events.on('phase2', () => { this.audio.setMode('boss2'); ui.callout('Huyết Nguyệt Giáng Thế', true); });
    events.on('playerDied', () => { if (this.duel) { this.duel.died(); return; } if (this.state !== 'playing') return; this.state = 'dead'; this.timer = 2.1; this.input.active = false; this.ui.releaseTouch(); this.progress.deaths++; this.audio.setMode('silent'); this.audio.play('gong', 0.7); this.save(); });
    this.encounters.onEngaged = (e) => this.onEngaged(e);
    this.encounters.onCleared = (e) => this.onCleared(e);
  }
  private onEngaged(e: Encounter): void {
    if (e.boss) { this.audio.play('gong'); const b = this.encounters.boss; if (b) { this.ui.areaBanner(b.def.name, b.def.title ?? '', true); this.ui.objective(`Đánh bại ${b.def.name}`); this.lockTarget = b; } this.save(); }
    if (e.id === 'bamboo:0') this.hint('guard', `Giữ ${K('Chuột phải')} để đỡ. Nhấn đúng lúc kiếm chạm để <b>gạt</b> và làm địch vỡ thế.<br>${K('Tab')} khóa mục tiêu.`, 14);
    if (e.id === 'bamboo:2' || e.id === 'temple:0') this.hint('moves', `Kết hợp hướng để ra biến chiêu: ${K('S')} ${K('Q')} lộn ngược phóng kiếm khí, ${K('W')} ${K('Q')} đâm phá thế, ${K('A')} ${K('Q')} xoay kiếm.<br>Nhấn ${K('Space')} giữa lúc chém để bay lên, rồi ${K('Chuột trái')} cắm kiếm xuống. Xem đủ ở bảng Tạm Dừng.`, 16);
    if (e.id === 'bamboo:1') this.hint('element', `Mỗi kẻ địch mang một hệ, ghi cạnh thanh máu. ${TOUCH ? 'Chạm tên hệ ở góc trái để đổi kiếm ý' : `Phím ${K('1')} đến ${K('5')} đổi kiếm ý`} để khắc hệ, sát thương tăng một nửa.<br>Kim khắc Mộc, Mộc khắc Thổ, Thổ khắc Thủy, Thủy khắc Hỏa, Hỏa khắc Kim.`, 16);
  }
  private onCleared(e: Encounter): void {
    if (!this.progress.cleared.includes(e.id)) this.progress.cleared.push(e.id);
    this.updatePortal();
    this.save();
    if (e.id === 'huashan:1') return;
    if (this.player.hp < this.player.maxHp * 0.8 || this.player.mp < this.player.maxMp * 0.5) this.hint('zen', `Hết trận rồi, nhấn ${K('T')} để ngồi thiền: thân bay lơ lửng, hồi máu và nội lực. Di chuyển là dừng.`, 12);
    const open = this.world.area.portal?.active;
    this.ui.notice(open ? 'Cổng dịch chuyển đã thức tỉnh' : 'Sát khí đã tan', 'gold');
    if (open) this.audio.play('portal', 0.7);
  }
  private finale(): void {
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
    if (this.input.consume('lock')) {
      if (this.lockTarget) { this.lockTarget = null; this.freeLook = true; }
      else {
        this.lockTarget = this.lockCandidates()[0] ?? null;
        if (!this.lockTarget) this.cam.yaw = this.player.yaw;
      }
      this.audio.play('ui', 0.6);
    }
    if (this.input.consume('targetNext') && this.lockTarget) {
      const c = this.lockCandidates().filter((e) => e !== this.lockTarget);
      if (c.length) this.lockTarget = c.sort((a, b) => wrapAngle(this.player.yawTo(a.pos) - this.cam.yaw) - wrapAngle(this.player.yawTo(b.pos) - this.cam.yaw))[0];
    }
    // Màn cảm ứng khó vừa đánh vừa xoay camera nên tự khóa địch, trừ khi người chơi đã chủ động bỏ khóa trong trận này
    if (TOUCH) { if (!this.inCombat) this.freeLook = false; else if (!this.lockTarget && !this.freeLook) this.retarget(); }
    const t = this.lockTarget;
    if (t && (!t.alive || t.distTo(this.player.pos) > 30)) this.retarget();
  }
  get inCombat(): boolean { if (this.duel) return this.enemies.some((e) => e.alive && e.distTo(this.player.pos) < 32); return this.encounters.engaged && this.enemies.some((e) => e.alive && e.alerted && e.distTo(this.player.pos) < 32); }

  spawnEnemy(kind: EnemyKind, x: number, z: number): Enemy {
    const e = createEnemy(this, kind);
    e.place(x, z, Math.atan2(this.player.pos.x - x, this.player.pos.z - z));
    this.enemies.push(e);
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
    this.player.savePrev();
    for (const e of this.enemies) e.savePrev();
    this.duel?.update(dt);
    this.updateLock();
    this.player.update(dt);
    for (const e of [...this.enemies]) e.update(dt * this.skills.arts.slowOf(e));
    this.separate();
    this.player.poseRig(dt);
    for (const e of this.enemies) e.poseRig(dt * this.skills.arts.slowOf(e));
    this.combat.update();
    this.projectiles.update(dt);
    this.skills.update(dt);
    this.swordDrops.update(dt);
    this.spells.tick(dt);
    this.stones.update(dt);
    if (this.state !== 'dead') this.encounters.update();
    this.input.tick(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].gone) { this.enemies[i].dispose(); this.enemies.splice(i, 1); }
    if (this.state === 'playing') this.interact();
    if (this.state === 'cultivate' && this.player.hurtT > 0) this.closeCultivate();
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
    if (portal?.active && portalTo && p.distTo(new THREE.Vector3(portal.x, 0, portal.z)) < 2.8) {
      this.ui.prompt(`${K('F')} Bước sang ${AREA_NAMES[portalTo]}`);
      if (this.input.consume('interact')) { this.audio.play('portal'); this.ui.prompt(null); void this.enterArea(portalTo); }
    } else if (shrine && !this.inCombat && p.distTo(new THREE.Vector3(shrine.x, 0, shrine.z)) < 2.5) {
      this.ui.prompt(`${K('F')} ${TOUCH ? 'Đả tọa tu luyện' : 'Đả tọa: hồi phục, lưu và tu luyện'}`);
      if (this.input.consume('interact')) this.rest();
    } else this.ui.prompt(null);
  }

  private frame(dt: number, alpha: number): void {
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
      const tall = cam.aspect < 1, wide = tall ? Math.max(cam.aspect, 0.42 + 0.1 * (1 - v.k)) : Math.min(1, cam.aspect / 1.6), d = (4.1 - 2.95 * v.k + (1 - v.side) * 0.75) / wide, y = 0.98 + 0.63 * v.k - (tall ? d * 0.125 : 0) - (1 - v.side) * 0.1, side = tall ? 0 : 0.24 * d * wide * v.side, s = Math.sin(AVATAR_SPOT.yaw), c = Math.cos(AVATAR_SPOT.yaw);
      cam.position.set(p.pos.x + s * d - c * side, p.pos.y + y + 0.04, p.pos.z + c * d + s * side);
      cam.lookAt(p.pos.x - c * side, p.pos.y + y, p.pos.z + s * side);
      if (cam.fov !== 30) { cam.fov = 30; cam.updateProjectionMatrix(); }
      this.world.update(dt, p.pos, cam.position);
      this.engine.focusShadow(p.pos.x, p.pos.y, p.pos.z);
    } else {
      this.player.interpolate(alpha, wdt);
      for (const e of this.enemies) e.interpolate(alpha, wdt);
      this.projectiles.interpolate(alpha);
      this.stones.render(this.engine.simTime);
      if (this.state === 'playing') { const l = this.input.takeLook(); this.cam.look(l.x, l.y); if (TOUCH && !this.lockTarget) this.cam.yaw -= this.input.direction().r * dt * 0.9; this.progress.playTime += dt; this.input.tickAutosave(dt); }
      const t = this.lockTarget;
      if (t) { this.camLock.pos.copy(t.renderPos); this.camLock.height = t.height; }
      this.cam.distance = damp(this.cam.distance, this.state === 'ending' ? 3.6 : this.encounters.boss ? 5.9 : 5, 2, wdt);
      if (this.state === 'ending' || this.state === 'victory') this.cam.yaw += dt * 0.16;
      if (!paused) this.cam.update(dt, this.player.focus, t ? this.camLock : null, this.collision);
      const p = this.player.renderPos;
      this.world.update(wdt, p, cam.position);
      this.engine.focusShadow(p.x, p.y, p.z);
      this.vfx.update(wdt);
      this.spells.update(wdt, cam);
      this.ui.update(wdt, this.player, this.skills, this.enemies, t, this.encounters.boss, cam);
      if (this.duel) { this.duel.flush(dt); if ((this.rankT -= dt) <= 0) { this.rankT = 0.4; this.ui.ranks(this.duel.ranks()); } }
      this.updateMusic();
      if (this.timer > 0 && (this.timer -= dt) <= 0) this.onTimer();
    }
    this.world.sky.mesh.position.copy(cam.position);
  }
  private updateMusic(): void {
    if (this.duel) return;
    if (this.state !== 'playing' && this.state !== 'cultivate') return;
    const b = this.encounters.boss;
    if (b) { if (this.audio.currentMode !== 'boss2') this.audio.setMode('boss'); }
    else this.audio.setMode(this.inCombat ? 'combat' : 'explore');
    this.audio.setWind(this.world.area.lighting.wind);
  }
  private onTimer(): void {
    if (this.state === 'dead') { this.input.releaseLock(); this.ui.showDeath(); }
    else if (this.state === 'ending') {
      this.stones.collectAll();
      this.save();
      this.state = 'victory';
      this.input.releaseLock();
      this.ui.showHud(false);
      this.ui.showVictory(this.progress);
    }
  }
}
/** Phòng riêng thì nhắc mã để rủ bạn, phòng chung thì chỉ nhắc luật. */
const link = (asked: string, room: string): string => (asked ? `Mã phòng: ${room.toUpperCase()}` : 'Tỷ thí tự do, ngã xuống sẽ hồi sinh');
const ORIGIN = new THREE.Vector3();
const NEAR_FADE = 2.6;
/** Chỗ đứng khi tạo dung mạo, ngay trong cảnh màn hình chính. */
const AVATAR_SPOT = { x: 0, z: 0, yaw: 0 };
