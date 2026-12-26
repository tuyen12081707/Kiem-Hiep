import * as THREE from 'three';
import { ARMS_ART, ARMS_STRIKES, MOVE, MOVE_ATTACKS, MOVE_IDS, MOVES, moveText } from '../core/balance';
import { clamp01, TAU } from '../core/math';
import type { MoveId, StrikeSpec } from '../core/types';
import { hotColor } from './ArtSystem';
import type { GameContext } from '../game/context';

const GOLD = new THREE.Color(1.3, 0.95, 0.4), DUSTY = new THREE.Color(0.4, 0.42, 0.36);
const spec = (id: MoveId, m: { damage: number; posture: number; knockback: number }, hitStop: number, ranged = true): StrikeSpec => ({ id, kind: 'normal', damage: m.damage, posture: m.posture, knockback: m.knockback, hitStop, ranged });
const CRESCENT = spec('waveBack', MOVE.crescents, 0.04), HEAVEN = spec('comboWave', MOVE.heaven, 0.12), DECOY = spec('dashBack', MOVE.retreat, 0.08), PLUNGE = spec('airStrike', MOVE.plunge, 0.09, false);

/** Biến chiêu: chiêu gốc cộng hướng di chuyển hoặc nối sau đòn khác. Số liệu ở MOVES và MOVE trong balance.ts. */
export class MoveSystem {
  readonly cooldowns = Object.fromEntries(MOVE_IDS.map((id) => [id, 0])) as Record<MoveId, number>;
  /** Biến chiêu ra gần nhất, để UI và harness theo dõi. */
  last: MoveId | null = null;
  private motion: { t: number; dur: number; dist: number; yaw: number; moved: number; ghostT: number } | null = null;
  private release: { id: 'waveBack' | 'comboWave'; t: number } | null = null;
  private readonly decoys: { pos: THREE.Vector3; t: number }[] = [];
  constructor(private readonly ctx: GameContext) {}

  private get hot(): THREE.Color { return hotColor(this.ctx.player.element); }
  /** Đang ở đoạn không được hủy (chưa phóng kiếm khí hoặc còn đang lộn, lướt). */
  get busy(): boolean { return this.release !== null || this.motion !== null; }
  reset(): void { for (const id of MOVE_IDS) this.cooldowns[id] = 0; this.interrupt(); this.decoys.length = 0; this.last = null; }
  interrupt(): void { this.motion = null; this.release = null; }

  ready(id: MoveId): boolean {
    const m = MOVES[id], { player } = this.ctx;
    // Vòng kiếm hộ thân chưa truyền được sang máy đối thủ nên khóa khi tỷ thí
    if (this.ctx.duel && id === 'swordShield') return false;
    return player.ready(m.skill) && this.cooldowns[id] <= 0 && player.mp >= m.mp * player.costMul;
  }
  /** Trả về false nếu chưa dùng được; khi đó người gọi ra chiêu gốc. */
  start(id: MoveId, wishYaw: number): boolean {
    if (!this.ready(id)) return false;
    const { player, vfx, cam, engine, events } = this.ctx, m = MOVES[id];
    player.mp -= m.mp * player.costMul;
    this.cooldowns[id] = m.cooldown * player.hasteOf(m.skill);
    this.last = id;
    events.emit('skill', { id: m.skill, name: moveText(player.arms, id).name, element: player.element });
    player.cancelAttack();
    player.guarding = false;
    const { arms } = this.ctx.skills, strikes = ARMS_STRIKES[player.arms.id];
    if (m.skill === 'wave') arms.spendIntent();
    if (arms.move(id, (dist, time) => this.move(wishYaw, dist, time))) return true;
    switch (id) {
      case 'waveFwd':
        player.aimAssist(8.5);
        player.startAttack(strikes?.waveFwd ?? MOVE_ATTACKS.waveFwd, player.attackSpeed);
        player.rig.setGlow(3);
        vfx.ghost(player.rig, this.hot, 0.45);
        vfx.dust(player.pos.x, player.pos.y, player.pos.z, 10, 1.8, DUSTY, 0.3);
        engine.rushBlur(0.7);
        cam.kick(6);
        this.ctx.sound('dash');
        break;
      case 'waveSide':
        player.aimAssist(5);
        player.startAttack(strikes?.waveSide ?? MOVE_ATTACKS.waveSide, player.attackSpeed);
        this.move(wishYaw, player.arms.id === 'song' ? ARMS_ART.song.side : MOVE.sideStep.distance, MOVE.sideStep.time);
        player.rig.setGlow(2.5);
        this.ctx.sound('slashHeavy');
        break;
      case 'waveBack':
        this.ctx.skills.takeAim(16, cam.yaw);
        player.beginCast(MOVE.backflip.time + 0.1);
        player.invuln = Math.max(player.invuln, MOVE.backflip.iframes);
        player.vy = MOVE.backflip.hop;
        player.grounded = false;
        player.rig.play('backflip', MOVE.backflip.time * 0.2, MOVE.backflip.time * 0.65, MOVE.backflip.time * 0.3);
        player.rig.setGlow(3);
        this.move(player.yaw + Math.PI, MOVE.backflip.distance, MOVE.backflip.time);
        this.release = { id, t: MOVE.backflip.release };
        vfx.dust(player.pos.x, player.pos.y, player.pos.z, 12, 1.8, DUSTY, 0.32);
        this.ctx.sound('jump');
        this.ctx.sound('dash');
        break;
      case 'dashBack':
        player.aimAssist(16, cam.yaw);
        this.decoys.push({ pos: player.pos.clone(), t: MOVE.retreat.fuse });
        vfx.ghost(player.rig, GOLD, MOVE.retreat.fuse + 0.25);
        vfx.ghost(player.rig, this.hot, MOVE.retreat.fuse);
        player.beginCast(MOVE.retreat.time + 0.05);
        player.invuln = Math.max(player.invuln, MOVE.retreat.iframes);
        player.rig.playFor('retreat', MOVE.retreat.time + 0.14);
        this.move(player.yaw + Math.PI, MOVE.retreat.distance, MOVE.retreat.time);
        engine.rushBlur(0.6);
        this.ctx.sound('dash');
        break;
      case 'comboWave':
        this.ctx.skills.takeAim(16);
        player.beginCast(MOVE.heaven.cast, true);
        player.rig.play(player.arms.shots ? player.arms.clips[2] : 'slash3', MOVE.heaven.release * 0.9, 0.12, MOVE.heaven.cast - MOVE.heaven.release);
        player.rig.setGlow(5);
        this.release = { id, t: MOVE.heaven.release };
        vfx.aura(player.pos, this.hot, 26, 1.6, true);
        this.ctx.sound('summon', undefined, 0.6);
        break;
      case 'airStrike':
        player.aimAssist(6);
        player.startAttack(MOVE_ATTACKS.airStrike);
        player.vy = MOVE.plunge.rise;
        player.rig.setGlow(1);
        this.ctx.sound('slash');
        break;
      case 'dodgeStrike':
        // Đâm trả đúng kẻ vừa né, kể cả khi đang quay lưng lại
        player.aimAssist(6.5, undefined, Math.PI);
        player.startAttack(MOVE_ATTACKS.dodgeStrike, player.attackSpeed);
        vfx.ghost(player.rig, this.hot, 0.35);
        this.ctx.sound('slashHeavy', undefined, 0.8);
        break;
      case 'counter':
        player.aimAssist(6, undefined, Math.PI);
        player.startAttack(MOVE_ATTACKS.counter, player.attackSpeed);
        player.riposteT = 0;
        player.invuln = Math.max(player.invuln, 0.2);
        player.rig.setGlow(2);
        vfx.ghost(player.rig, this.hot, 0.3);
        cam.kick(4);
        this.ctx.sound('slashHeavy');
        break;
      default: this.ctx.skills.arts.move(id);
    }
    return true;
  }
  private move(yaw: number, dist: number, dur: number): void { this.motion = { t: 0, dur, dist, yaw, moved: 0, ghostT: 0 }; }

  /** Player gọi khi đòn đánh vừa bước sang pha mới. */
  onPhase(id: string, phase: 'windup' | 'active' | 'recovery' | 'end' | null): void {
    if (!phase) return;
    const { player, vfx, cam } = this.ctx;
    if (id.startsWith('waveSide') && phase === 'active') {
      vfx.ring(player.pos.x, player.pos.y + 0.05, player.pos.z, 3.4, this.hot, 0.45);
      vfx.dust(player.pos.x, player.pos.y, player.pos.z, 14, 2.6, DUSTY, 0.32);
      cam.shake(0.16);
    }
    if (id === 'airStrike' && phase === 'active') player.vy = Math.min(player.vy, -5);
    if (phase === 'recovery' || phase === 'end') player.rig.setGlow(0);
  }
  /** Cắm kiếm chạm đất: chấn động rồi chuyển thẳng sang thu chiêu. */
  private landPlunge(): void {
    const { player, combat, engine } = this.ctx, a = player.attack;
    if (!a || a.def.id !== 'airStrike' || a.phase !== 'active' || !player.grounded) return;
    a.t = a.windup + a.active;
    a.phase = 'recovery';
    player.rig.seekRecovery();
    player.rig.setGlow(0);
    const x = player.pos.x + Math.sin(player.yaw) * 0.6, z = player.pos.z + Math.cos(player.yaw) * 0.6;
    combat.shockwave(x, z, MOVE.plunge.radius, this.hot, 0.45);
    this.ctx.sound('slam', player.pos, 0.7);
    engine.hitStop(0.05);
    combat.blast(player, x, z, MOVE.plunge.radius, PLUNGE, MOVE.plunge.damage);
  }
  private fire(id: 'waveBack' | 'comboWave'): void {
    const { player, projectiles, vfx, cam, world } = this.ctx;
    // Binh khí khác bắn thứ của mình thay cho kiếm khí
    const own = id === 'waveBack' ? player.arms.back : player.arms.heaven, big = id === 'comboWave';
    if (own) this.ctx.skills.scatter(own.shot, { ...(big ? HEAVEN : CRESCENT), posture: own.posture, knockback: own.shot.count > 3 ? 1.2 : big ? HEAVEN.knockback : CRESCENT.knockback }, own.damage * player.powerOf('wave'));
    const n = own ? 0 : id === 'waveBack' ? MOVE.crescents.count : 1, d = id === 'waveBack' ? MOVE.crescents : MOVE.heaven, sp = id === 'waveBack' ? MOVE.crescents.spread : 0;
    for (let i = 0; i < n; i++) {
      const yaw = player.yaw + (n > 1 ? (i / (n - 1) - 0.5) * sp : 0);
      const from = new THREE.Vector3(player.pos.x + Math.sin(yaw) * 0.8, player.pos.y + 1.05, player.pos.z + Math.cos(yaw) * 0.8);
      projectiles.fire({ type: 'crescent', src: player, from, yaw, speed: d.speed, life: d.life, radius: d.radius, spec: id === 'waveBack' ? CRESCENT : HEAVEN, mul: d.damage * player.powerOf('wave'), color: this.hot });
    }
    this.ctx.spells.sigil(player.center(new THREE.Vector3()).add(new THREE.Vector3(Math.sin(player.yaw) * 0.9, 0.1, Math.cos(player.yaw) * 0.9)), player.yaw, id === 'comboWave' ? 1.7 : 1.1, this.hot, 0.45);
    vfx.flashLight(player.pos.x, player.pos.y + 1.2, player.pos.z, this.hot, id === 'comboWave' ? 90 : 50);
    player.rig.setGlow(0);
    this.ctx.sound('wave', undefined, id === 'comboWave' ? 1.2 : 0.9);
    if (id !== 'comboWave') { cam.shake(0.2); return; }
    this.ctx.spells.show('heaven', player.pos.x, player.pos.z, player.yaw);
    vfx.ring(player.pos.x, player.pos.y, player.pos.z, 3.2, this.hot, 0.5);
    vfx.dust(player.pos.x, player.pos.y, player.pos.z, 22, 3, DUSTY, 0.45);
    this.ctx.sound('thunder', undefined, 0.35);
    world.flash(0.35);
    cam.shake(0.45);
    cam.kick(7);
  }

  update(dt: number): void {
    for (const id of MOVE_IDS) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    const { player, vfx, combat } = this.ctx, m = this.motion;
    if (m) {
      m.t += dt;
      const k = clamp01(m.t / m.dur), want = m.dist * (1 - (1 - k) ** 2), step = want - m.moved;
      m.moved = want;
      player.moveBy(Math.sin(m.yaw) * step, Math.cos(m.yaw) * step);
      if ((m.ghostT -= dt) <= 0) { m.ghostT = 0.07; vfx.ghost(player.rig, this.hot, 0.32); }
      if (k >= 1) this.motion = null;
    }
    if (this.release && (this.release.t -= dt) <= 0) { const { id } = this.release; this.release = null; if (player.alive) this.fire(id); }
    this.landPlunge();
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.t -= dt;
      const a = Math.random() * TAU;
      vfx.particle(d.pos.x + Math.cos(a) * 1.4, d.pos.y + 0.3 + Math.random() * 1.4, d.pos.z + Math.sin(a) * 1.4, -Math.cos(a) * 3, 0, -Math.sin(a) * 3, GOLD, 0.05, 0.35, 0, 0, true, 1.6);
      if (d.t > 0) continue;
      this.decoys.splice(i, 1);
      combat.shockwave(d.pos.x, d.pos.z, MOVE.retreat.radius, GOLD, 0.5);
      vfx.sparks(new THREE.Vector3(d.pos.x, d.pos.y + 1, d.pos.z), GOLD, 30, 8);
      this.ctx.sound('slam', d.pos);
      combat.blast(player, d.pos.x, d.pos.z, MOVE.retreat.radius, DECOY, MOVE.retreat.damage * player.powerOf('dash'));
    }
  }
}
