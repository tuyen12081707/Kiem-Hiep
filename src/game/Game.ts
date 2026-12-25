import * as THREE from 'three';
import { SKILLS } from '../core/balance';
import { EventBus } from '../core/EventBus';
import { damp, wrapAngle } from '../core/math';
import type { AreaId, EnemyKind, SkillId, UpgradeId } from '../core/types';
import { CombatSystem } from '../combat/CombatSystem';
import { Projectiles } from '../combat/Projectiles';
import { SkillSystem } from '../combat/SkillSystem';
import { AudioSynth, type Sfx } from '../engine/AudioSynth';
import { CameraRig } from '../engine/CameraRig';
import { GameEngine } from '../engine/GameEngine';
import { InputManager } from '../engine/InputManager';
import { newProgress, type Progress, type Settings } from '../engine/SaveStore';
import { defaultAvatar, type Avatar } from '../entities/Avatar';
import { createEnemy, type Enemy } from '../entities/EnemyFactory';
import { Player } from '../entities/Player';
import { SpiritStones } from '../entities/SpiritStones';
import { SwordDrops } from '../fx/SwordDrops';
import { U } from '../engine/materials';
import { JADE, VfxSystem } from '../fx/VfxSystem';
import { UIManager } from '../ui/UIManager';
import type { Encounter } from '../world/Area';
import type { CollisionWorld } from '../world/Collision';
import { WorldBuilder } from '../world/WorldBuilder';
import type { GameContext, GameEvents } from './context';
import { Encounters } from './Encounters';

export type GameState = 'loading' | 'title' | 'avatar' | 'playing' | 'paused' | 'cultivate' | 'dead' | 'ending' | 'victory';
const AREA_NAMES: Record<AreaId, string> = { bamboo: 'Rừng Trúc Thanh Phong', temple: 'Cổ Tự Hoang Phế', huashan: 'Đỉnh Hoa Sơn' };
const K = (k: string): string => `<kbd>${k}</kbd>`;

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
  readonly combat: CombatSystem;
  readonly skills: SkillSystem;
  readonly projectiles: Projectiles;
  readonly stones: SpiritStones;
  readonly player: Player;
  readonly enemies: Enemy[] = [];
  lockTarget: Enemy | null = null;
  state: GameState = 'loading';
  readonly ui: UIManager;
  private readonly encounters: Encounters;
  private progress: Progress = newProgress();
  private settings: Settings;
  private titleAngle = 0.9;
  private readonly avatarView = { yaw: 0, close: true, k: 1 };
  private avatarNew = true;
  private pendingAvatar: { a: Avatar; faceOnly: boolean } | null = null;
  private timer = 0;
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
    this.vfx = new VfxSystem(this.engine.scene, this.engine.points[4]);
    this.swordDrops = new SwordDrops(this.engine.scene);
    this.combat = new CombatSystem(this);
    this.skills = new SkillSystem(this);
    this.projectiles = new Projectiles(this);
    this.player = new Player(this);
    this.stones = new SpiritStones(this);
    this.encounters = new Encounters(this);
    this.ui = new UIManager(uiEl, {
      start: () => this.openAvatar(true), editAvatar: () => this.openAvatar(false),
      avatar: { change: (a, faceOnly) => this.previewAvatar(a, faceOnly), done: (a) => this.finishAvatar(a), cancel: () => this.closeAvatar(), view: (v) => { this.avatarView.yaw += v.yaw ?? 0; if (v.close !== undefined) this.avatarView.close = v.close; } },
      continueGame: () => this.begin(this.input.loadProgress() ?? newProgress()),
      newJourney: () => this.begin({ ...this.snapshot(), area: 'bamboo', cleared: [], finished: false }),
      resume: () => this.resume(), toTitle: () => void this.toTitle(), respawn: () => void this.respawn(),
      closeCultivate: () => this.closeCultivate(), buy: (id) => this.buy(id), learn: (id) => this.learn(id), breakthrough: () => this.breakthrough(),
      settings: (s) => this.applySettings(s), click: () => { this.audio.unlock(); this.audio.play('ui'); },
    }, this.settings);
    this.applySettings(this.settings);
    this.wireEvents();
    window.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('keydown', () => this.audio.unlock());
  }
  get collision(): CollisionWorld { return this.world.area.collision; }

  async boot(): Promise<void> {
    this.ui.setFade(true, 'Đang mài kiếm...');
    this.engine.start({ fixed: (dt) => this.fixed(dt), frame: (dt, a) => this.frame(dt, a), breakFreeze: () => this.state === 'playing' && this.player.alive && (this.input.peek('jump') || this.input.peek('dodge') || this.input.peek('guard')) });
    await Promise.all([document.fonts.ready, this.warmUp()]);
    this.enterTitle();
  }
  /** Dựng tạm một lần các hiệu ứng để shader được compile trước khi vào trận. */
  private async warmUp(): Promise<void> {
    this.vfx.ghost(this.player.rig, JADE, 0.01);
    await this.engine.warmUp();
  }

  // ───────────── Vòng đời ─────────────
  private enterTitle(): void {
    this.state = 'title';
    this.player.rig.setVisible(false);
    this.engine.paused = false;
    this.input.active = false;
    this.input.releaseLock();
    this.audio.duck(false);
    this.audio.setMode('title');
    this.audio.setWind(1);
    const save = this.input.loadProgress();
    this.ui.showTitle(save, save ? AREA_NAMES[save.area] : '');
    this.ui.setFade(false);
  }
  private async toTitle(): Promise<void> {
    this.state = 'loading';
    this.engine.paused = false;
    this.input.active = false;
    await this.fadeOut();
    this.clearArea(); // nhặt nốt Linh Thạch còn trên đất rồi mới lưu
    this.save();
    this.ui.hideScreens();
    this.world.load('title');
    await this.engine.warmUp();
    this.enterTitle();
  }
  // ───────────── Dung mạo ─────────────
  private openAvatar(fresh: boolean): void {
    if (this.state !== 'title') return;
    const save = this.input.loadProgress();
    this.avatarNew = fresh || !save;
    this.state = 'avatar';
    const a = save?.avatar ?? defaultAvatar();
    U.uNear.value = 0.05;
    this.player.setAvatar(a);
    this.player.place(AVATAR_SPOT.x, AVATAR_SPOT.z, AVATAR_SPOT.yaw);
    this.player.pos.y = this.player.prev.y = this.collision.heightAt(AVATAR_SPOT.x, AVATAR_SPOT.z);
    this.player.rig.stop(0.01);
    this.player.rig.setVisible(true);
    this.avatarView.yaw = 0;
    this.avatarView.k = 1;
    this.ui.openAvatar(a, this.avatarNew ? 'Nhập giang hồ' : 'Lưu dung mạo');
  }
  private previewAvatar(a: Avatar, faceOnly: boolean): void {
    // Gộp nhiều thay đổi trong cùng một khung hình
    this.pendingAvatar = { a, faceOnly: faceOnly && (this.pendingAvatar?.faceOnly ?? true) };
  }
  private closeAvatar(): void {
    if (this.state !== 'avatar') return;
    this.pendingAvatar = null;
    U.uNear.value = NEAR_FADE;
    this.enterTitle();
  }
  private finishAvatar(a: Avatar): void {
    if (this.state !== 'avatar') return;
    this.pendingAvatar = null;
    U.uNear.value = NEAR_FADE;
    if (this.avatarNew) { this.begin({ ...newProgress(), avatar: a }); return; }
    const save = this.input.loadProgress();
    if (save) this.input.saveProgress({ ...save, avatar: a });
    this.enterTitle();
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
    this.vfx.clear();
    this.engine.clearEffects();
    this.world.setBloodMoon(false);
    this.ui.clearTransient();
  }
  private async enterArea(id: AreaId): Promise<void> {
    this.state = 'loading';
    this.input.active = false;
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
    if (id === 'bamboo') this.hint('move', `${K('W')} ${K('A')} ${K('S')} ${K('D')} di chuyển, chuột để xoay nhìn.<br>${K('Chuột trái')} ra kiếm, ${K('Space')} khinh công, ${K('Shift')} né tránh.`, 12);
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
    this.engine.paused = true;
    this.input.active = false;
    this.input.clear();
    this.input.releaseLock();
    this.audio.duck(true);
    this.save();
    this.ui.showPause('pause');
  }
  private resume(): void {
    if (this.state !== 'paused') return;
    this.ui.hidePause();
    this.input.requestLock();
    this.play();
  }

  // ───────────── Tu luyện ─────────────
  private openCultivate(): void {
    if (this.state !== 'playing' || !this.player.alive || !this.player.grounded) return;
    if (this.inCombat) { this.ui.notice('Sát khí còn quanh đây, chưa thể đả tọa', 'warn'); this.audio.play('deny'); return; }
    this.state = 'cultivate';
    this.input.active = false;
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
  private breakthrough(): void {
    if (!this.player.breakthrough()) return;
    this.audio.play('breakthrough');
    this.world.flash(0.9);
    this.vfx.ring(this.player.pos.x, this.player.pos.y, this.player.pos.z, 7, JADE, 1.1);
    this.vfx.aura(this.player.pos, JADE, 90, 2.4, true);
    this.ui.renderCultivate(this.player);
    this.save();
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
    return { ...this.progress, stones: p.stones, realm: p.realm, upgrades: { ...p.upgrades }, skills: [...p.skills] };
  }
  private save(): void { if (this.state !== 'title') { this.progress = this.snapshot(); this.input.saveProgress(this.progress); } }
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
    this.input.bindAutosave(() => (this.state === 'playing' || this.state === 'paused' || this.state === 'cultivate' ? this.snapshot() : null));
    this.input.onLockLost = () => { this.lockLostAt = performance.now(); this.pause(); };
    this.input.onUiAction = (a) => {
      if (a === 'cultivate') { if (this.state === 'cultivate') this.closeCultivate(); else this.openCultivate(); return; }
      // Vài trình duyệt gửi cả phím Esc lẫn sự kiện mất khóa chuột: bỏ qua phím ngay sau đó
      if (performance.now() - this.lockLostAt < 300) return;
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'cultivate') this.closeCultivate();
      else if (this.state === 'avatar') this.closeAvatar();
      else if (this.state === 'title' && ui.helpOpen) ui.hidePause();
    };
    this.world.onThunder = (d) => { const wait = d * 6; setTimeout(() => { if (this.state !== 'paused') this.audio.play('thunder', Math.max(0.12, 0.62 - d / 420)); }, wait); };
    events.on('damage', (d) => ui.damage(d));
    events.on('skill', (s) => { if (s.id !== 'dash') ui.callout(s.name, s.id === 'boss'); else ui.callout(s.name, false); });
    events.on('danger', ({ actor }) => { ui.danger(actor); this.hint('danger', `<b>NGUY</b> là đòn không thể đỡ hay gạt. Nhấn ${K('Shift')} để né khi địch lao tới.`); });
    events.on('notice', (n) => ui.notice(n.text, n.tone));
    events.on('stones', () => { ui.bumpStones(); if (!this.player.skills.has('wave') && this.player.stones >= SKILLS.wave.cost) this.hint('cultivate', `Đã đủ Linh Thạch để lĩnh ngộ ${SKILLS.wave.name}. Nhấn ${K('C')} khi ngoài trận để tu luyện.`, 12); });
    events.on('parry', () => { this.progress.parries++; });
    events.on('enemyBroken', () => this.hint('broken', `Địch đã gãy thế! Áp sát rồi nhấn ${K('Chuột trái')} để tung <b>Phá Thế</b>.`));
    events.on('enemyDied', ({ enemy }) => {
      this.progress.kills++;
      if (enemy.def.boss) { this.engine.slowMotion(1.6, 0.25); this.cam.kick(-10); }
      if (enemy === this.lockTarget) this.retarget();
      if (enemy.kind === 'bloodSwordLord') this.finale();
    });
    events.on('phase2', () => { this.audio.setMode('boss2'); ui.callout('Huyết Nguyệt Giáng Thế', true); });
    events.on('playerDied', () => { if (this.state !== 'playing') return; this.state = 'dead'; this.timer = 2.1; this.input.active = false; this.progress.deaths++; this.audio.setMode('silent'); this.audio.play('gong', 0.7); this.save(); });
    this.encounters.onEngaged = (e) => this.onEngaged(e);
    this.encounters.onCleared = (e) => this.onCleared(e);
  }
  private onEngaged(e: Encounter): void {
    if (e.boss) { this.audio.play('gong'); const b = this.encounters.boss; if (b) { this.ui.areaBanner(b.def.name, b.def.title ?? '', true); this.ui.objective(`Đánh bại ${b.def.name}`); this.lockTarget = b; } this.save(); }
    if (e.id === 'bamboo:0') this.hint('guard', `Giữ ${K('Chuột phải')} để đỡ. Nhấn đúng lúc kiếm chạm để <b>gạt</b> và làm địch vỡ thế.<br>${K('Tab')} khóa mục tiêu.`, 14);
    if (e.id === 'bamboo:2' || e.id === 'temple:0') this.hint('moves', `Kết hợp hướng để ra biến chiêu: ${K('S')} ${K('Q')} lộn ngược phóng kiếm khí, ${K('W')} ${K('Q')} đâm phá thế, ${K('A')} ${K('Q')} xoay kiếm.<br>Nhấn ${K('Space')} giữa lúc chém để bay lên, rồi ${K('Chuột trái')} cắm kiếm xuống. Xem đủ ở bảng Tạm Dừng.`, 16);
    if (e.id === 'bamboo:1') this.hint('element', `Mỗi kẻ địch mang một hệ, ghi cạnh thanh máu. Phím ${K('1')} đến ${K('5')} đổi kiếm ý để khắc hệ, sát thương tăng một nửa.<br>Kim khắc Mộc, Mộc khắc Thổ, Thổ khắc Thủy, Thủy khắc Hỏa, Hỏa khắc Kim.`, 16);
  }
  private onCleared(e: Encounter): void {
    if (!this.progress.cleared.includes(e.id)) this.progress.cleared.push(e.id);
    this.updatePortal();
    this.save();
    if (e.id === 'huashan:1') return;
    const open = this.world.area.portal?.active;
    this.ui.notice(open ? 'Cổng dịch chuyển đã thức tỉnh' : 'Sát khí đã tan', 'gold');
    if (open) this.audio.play('portal', 0.7);
  }
  private finale(): void {
    this.state = 'ending';
    this.timer = 6;
    this.input.active = false;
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
      if (this.lockTarget) this.lockTarget = null;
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
    const t = this.lockTarget;
    if (t && (!t.alive || t.distTo(this.player.pos) > 30)) this.retarget();
  }
  get inCombat(): boolean { return this.encounters.engaged && this.enemies.some((e) => e.alive && e.alerted && e.distTo(this.player.pos) < 32); }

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
    this.updateLock();
    this.player.update(dt);
    for (const e of [...this.enemies]) e.update(dt);
    this.separate();
    this.player.poseRig(dt);
    for (const e of this.enemies) e.poseRig(dt);
    this.combat.update();
    this.projectiles.update(dt);
    this.skills.update(dt);
    this.swordDrops.update(dt);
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
      a.moveBy(-nx * k * (heavy ? 1.7 : 1), -nz * k * (heavy ? 1.7 : 1));
      if (!heavy) b.moveBy(nx * k, nz * k);
    }
  }
  private interact(): void {
    const { portal, shrine, portalTo } = this.world.area, p = this.player;
    if (!p.alive) return;
    if (portal?.active && portalTo && p.distTo(new THREE.Vector3(portal.x, 0, portal.z)) < 2.8) {
      this.ui.prompt(`${K('F')} Bước sang ${AREA_NAMES[portalTo]}`);
      if (this.input.consume('interact')) { this.audio.play('portal'); this.ui.prompt(null); void this.enterArea(portalTo); }
    } else if (shrine && !this.inCombat && p.distTo(new THREE.Vector3(shrine.x, 0, shrine.z)) < 2.5) {
      this.ui.prompt(`${K('F')} Đả tọa: hồi phục, lưu và tu luyện`);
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
      if (this.pendingAvatar) { this.player.setAvatar(this.pendingAvatar.a, this.pendingAvatar.faceOnly); this.pendingAvatar = null; }
      const v = this.avatarView, p = this.player;
      v.k = damp(v.k, v.close ? 1 : 0, 6, dt);
      p.yaw = p.prevYaw = AVATAR_SPOT.yaw + v.yaw;
      p.interpolate(1, dt);
      // Máy quay chân dung: cận mặt khi nặn mặt, lùi toàn thân khi chọn y phục. Nhân vật nằm nửa phải, bảng chỉnh ở nửa trái
      const wide = Math.min(1, cam.aspect / 1.6), d = (4.1 - 2.95 * v.k) / wide, y = 0.98 + 0.63 * v.k, side = (0.24 * d * wide), s = Math.sin(AVATAR_SPOT.yaw), c = Math.cos(AVATAR_SPOT.yaw);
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
      if (this.state === 'playing') { const l = this.input.takeLook(); this.cam.look(l.x, l.y); this.progress.playTime += dt; this.input.tickAutosave(dt); }
      const t = this.lockTarget;
      if (t) { this.camLock.pos.copy(t.renderPos); this.camLock.height = t.height; }
      this.cam.distance = damp(this.cam.distance, this.state === 'ending' ? 3.6 : this.encounters.boss ? 5.9 : 5, 2, wdt);
      if (this.state === 'ending' || this.state === 'victory') this.cam.yaw += dt * 0.16;
      if (!paused) this.cam.update(dt, this.player.renderPos, t ? this.camLock : null, this.collision);
      const p = this.player.renderPos;
      this.world.update(wdt, p, cam.position);
      this.engine.focusShadow(p.x, p.y, p.z);
      this.vfx.update(wdt);
      this.ui.update(wdt, this.player, this.skills, this.enemies, t, this.encounters.boss, cam);
      this.updateMusic();
      if (this.timer > 0 && (this.timer -= dt) <= 0) this.onTimer();
    }
    this.world.sky.mesh.position.copy(cam.position);
  }
  private updateMusic(): void {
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
const ORIGIN = new THREE.Vector3();
const NEAR_FADE = 2.6;
/** Chỗ đứng khi tạo dung mạo, ngay trong cảnh màn hình chính. */
const AVATAR_SPOT = { x: -0.35, z: -0.75, yaw: -2.9 };
