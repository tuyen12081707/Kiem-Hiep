import * as THREE from 'three';
import { ARMS_ART, MOVE, WAVE } from '../core/balance';
import { clamp01, distToSegment, TAU, wrapAngle } from '../core/math';
import type { AttackDef, MoveId, ProjectileSpec, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import { GroundKnives } from '../fx/GroundKnives';
import type { GameContext } from '../game/context';
import type { ArtKit } from './PathArts';

const A = ARMS_ART, STANCE_GAP = 0.3;
const GOLD = new THREE.Color(1.05, 0.58, 0.11), DUSTY = new THREE.Color(0.4, 0.42, 0.36), YIN = new THREE.Color(0.16, 0.2, 0.42), YANG = new THREE.Color(0.8, 0.86, 1);
const spec = (id: string, m: { posture: number; knockback?: number }, hitStop: number, ranged = true): StrikeSpec => ({ id, kind: 'normal', damage: 1, posture: m.posture, knockback: m.knockback ?? 0.6, hitStop, ranged });
const S = {
  flurry: spec('wave', A.thuong.flurry, 0.012), lance: spec('waveBack', A.thuong.lance, 0.06), lanceHeaven: spec('comboWave', A.thuong.heaven, 0.12), skewer: spec('dash', A.thuong.charge, 0.04), plant: spec('swords', A.thuong.plant, 0.06),
  bull: spec('dash', A.trong.charge, 0.09), slam: spec('swords', A.trong.leap, 0.07), core: spec('swords', { posture: 30, knockback: 3 }, 0.1), quake: spec('waveBack', A.trong.quake, 0.08),
  blink: spec('dash', A.song.blink, 0.05), dance: spec('swords', A.song.dance, 0.018), danceLast: spec('swords', { posture: 22, knockback: 6 }, 0.09),
  hop: spec('dash', A.cung.hop, 0.025), rain: spec('swords', { posture: A.cung.rain.posture, knockback: 0 }, 0), chain: spec('waveFwd', A.cung.chain, 0.018), shift: spec('waveSide', A.cung.side, 0.025),
  burst: spec('mark', A.truong.burst, 0.04), leave: spec('dash', A.truong.blink, 0.05), pull: spec('swords', { posture: 3, knockback: 0 }, 0), taiji: spec('swords', A.truong.taiji, 0.12), pillar: spec('waveFwd', A.truong.pillars, 0.03), orbs: spec('waveSide', A.truong.side, 0.02),
  boomerang: spec('dash', { posture: A.phi.dash.posture, knockback: 1 }, 0.03), recall: spec('swords', A.phi.recall, 0.01), needle: spec('waveFwd', A.phi.needle, 0.035), ring: spec('waveSide', A.phi.ring, 0.015),
};
interface Rush { t: number; time: number; dist: number; yaw: number; moved: number; ghostT: number; width: number; color: THREE.Color; hit: Set<Actor>; onHit: ((e: Enemy) => boolean | void) | null; onStep: ((dx: number, dz: number) => void) | null; onEnd: (() => void) | null }
const AMBER = new THREE.Color(0xff9a30);
/** Thanh trạng thái của cơ chế riêng để HUD vẽ: `n` trên `max` vạch, hoặc `k` từ 0 tới 1. */
export interface TraitState { n: number; max: number; k: number }

/** Lối đánh riêng của từng binh khí: cơ chế luôn có hiệu lực, chiêu E và R, biến chiêu của Q. Trường kiếm giữ E và R gốc ở SkillSystem. */
export class ArmsArts {
  /** Hệ số của chiêu Q đang ra, do Kiếm ý. */ boost = 1;
  private intent = 0;
  private flurryN = 0; private flurryT = 0;
  private rush: Rush | null = null;
  private pulled = 0;
  private readonly marks = new WeakMap<Actor, { n: number; at: number }>();
  private marked: Actor | null = null;
  private clock = 0;
  readonly knives: GroundKnives;
  constructor(private readonly ctx: GameContext, private readonly kit: ArtKit) { this.knives = new GroundKnives(ctx.engine.scene, A.phi.keep); }

  private get id() { return this.ctx.player.arms.id; }
  private get hot(): THREE.Color { return this.kit.hot(this.ctx.player.element); }
  /** Đang lao, húc hay hiện hình: chưa được hủy. */
  get rushing(): boolean { return this.rush !== null; }
  /** Đang húc: chịu đòn nhẹ hơn và không bị khựng. */
  get ramming(): boolean { return this.rush !== null && this.id === 'trong'; }
  reset(): void { this.boost = 1; this.intent = this.flurryN = 0; this.rush = null; this.pulled = 0; this.marked = null; this.knives.clear(); }
  interrupt(): void { this.rush = null; this.pulled = 0; }

  // ───────────── Cơ chế riêng ─────────────
  trait(): TraitState | null {
    const { player } = this.ctx;
    switch (this.id) {
      case 'kiem': return { n: this.intent, max: A.kiem.stacks, k: 0 };
      case 'song': return { n: this.flurryN, max: A.song.max, k: 0 };
      case 'truong': { const m = this.marked && this.marked.alive ? this.marks.get(this.marked) : null; return { n: m && m.at > this.clock ? m.n : 0, max: A.truong.marks, k: 0 }; }
      case 'phi': return { n: this.knives.count, max: A.phi.keep, k: 0 };
      case 'cung': return { n: 0, max: 0, k: this.pulled };
      case 'trong': return { n: 0, max: 0, k: player.attack ? 1 : 0 };
      default: return null;
    }
  }
  /** Kiếm ý: thêm một tầng. */
  private sharpen(): void {
    if (this.id !== 'kiem' || this.intent >= A.kiem.stacks) return;
    const { player, vfx } = this.ctx;
    this.intent++;
    vfx.aura(player.pos, this.hot, 8 + this.intent * 4, 1, true);
    if (this.intent === A.kiem.stacks) { vfx.ring(player.pos.x, player.pos.y + 0.05, player.pos.z, 1.7, this.hot, 0.5); this.ctx.sound('upgrade', undefined, 0.35); }
  }
  onParry(): void { this.sharpen(); }
  /** Vừa ra một chiêu Q bất kỳ: dùng hết Kiếm ý nếu đã đủ. */
  spendIntent(): void { this.boost = 1; if (this.id === 'kiem' && this.intent >= A.kiem.stacks) { this.intent = 0; this.boost = A.kiem.boost; } }
  /** Nhịp đánh thường cộng thêm. */
  get haste(): number { return this.id === 'song' ? 1 + this.flurryN * A.song.stack : 1; }
  /** Hệ số của nhát cận chiến sắp trúng. */
  swing(def: AttackDef, foe: Actor): number {
    const { player } = this.ctx;
    let k = def.id.startsWith('waveFwd') || def.id.startsWith('waveSide') ? this.boost : 1;
    if (this.id === 'thuong') { const gap = player.distTo(foe.pos) - foe.radius; k *= gap > A.thuong.far ? A.thuong.tip : gap < A.thuong.near ? A.thuong.hug : 1; }
    if (this.behind(foe)) k *= A.song.back;
    return k;
  }
  /** Song nhận đứng sau lưng mục tiêu. */
  private behind(foe: Actor): boolean { const { player } = this.ctx; return this.id === 'song' && Math.abs(wrapAngle(foe.yawTo(player.pos) - foe.yaw)) > 1.9; }
  /** Nhát cận chiến vừa trúng. `first` là kẻ đầu tiên của nhát này. */
  onMelee(def: AttackDef, first: boolean): void {
    if (this.id === 'kiem' && first && def.id.startsWith('combo3')) this.sharpen();
    if (this.id === 'song' && first) { this.flurryN = Math.min(A.song.max, this.flurryN + 1); this.flurryT = A.song.hold; }
  }
  /** Linh cầu vừa trúng: để lại một ấn, đủ ấn thì nổ. */
  onOrb(foe: Actor): void {
    if (this.id !== 'truong' || !foe.alive) return;
    const { vfx, spells, combat, player } = this.ctx, old = this.marks.get(foe), n = (old && old.at > this.clock ? old.n : 0) + 1, c = this.hot;
    this.marked = foe;
    vfx.ring(foe.pos.x, foe.pos.y + 0.08, foe.pos.z, 0.6 + n * 0.25, c, 0.35);
    if (n < A.truong.marks) { this.marks.set(foe, { n, at: this.clock + A.truong.hold }); return; }
    this.marks.delete(foe);
    this.kit.after(0.07, () => {
      const b = A.truong.burst, { x, y, z } = foe.pos;
      spells.pillar(x, y, z, b.radius * 0.45, 4.4, c, 0.4); vfx.ring(x, y, z, b.radius, c, 0.4); vfx.sparks(foe.center(new THREE.Vector3()), c, 24, 8);
      this.ctx.sound('hitHeavy', foe.pos, 0.8);
      combat.blast(player, x, z, b.radius, S.burst, b.damage * player.skillPower);
    });
  }
  /** Phi đao bay hết đường: cắm lại trên đất. */
  dropKnife(p: THREE.Vector3): void { if (this.id === 'phi') this.knives.drop(p.x, this.ctx.collision.heightAt(p.x, p.z), p.z, A.phi.life); }
  private pick(): void {
    const { player, vfx, skills } = this.ctx, at = this.knives.take(player.pos.x, player.pos.z, A.phi.pick);
    if (!at) return;
    vfx.sparks(at, this.hot, 7, 3, 0.04);
    skills.cooldowns.wave = Math.max(0, skills.cooldowns.wave - A.phi.refund);
    player.gainMp(A.phi.mp);
    this.ctx.sound('block', at, 0.25);
  }
  // Giương cung
  get drawn(): number { return this.pulled; }
  /** Giữ nút khi sắp buông tên: đứng lại ở pha kéo dây. Trả về true nếu nhát này đang được giữ. */
  draw(dt: number): boolean {
    const { player, input, vfx, cam, skills } = this.ctx, a = player.attack;
    if (this.id !== 'cung' || !a || a.phase !== 'windup' || !a.def.projectile || !a.def.id.startsWith('combo')) return false;
    if (a.t + dt < a.windup || !input.drawing) return false;
    const was = this.pulled;
    this.pulled = Math.min(1, this.pulled + dt / A.cung.draw.time);
    skills.clearQueue();
    skills.keepAim();
    if (was === 0) this.ctx.sound('bow', undefined, 0.3);
    if (this.pulled > A.cung.draw.from) { player.rig.setGlow(this.pulled * 5); if (Math.random() < 0.5) vfx.aura(player.pos, this.hot, 1, 0.9, true); }
    if (was < 1 && this.pulled === 1) { vfx.ring(player.pos.x, player.pos.y + 0.06, player.pos.z, 1.5, this.hot, 0.35); this.ctx.sound('parry', undefined, 0.25); cam.kick(2); }
    return true;
  }
  /** Buông dây: trả về mũi tên theo sức kéo, null nếu chỉ bấm nhanh. */
  release(def: AttackDef): { shot: ProjectileSpec; damage: number; posture: number } | null {
    const k = this.pulled, d = A.cung.draw, base = this.ctx.player.arms.shots?.[2];
    this.pulled = 0;
    if (k <= d.from || !base) return null;
    this.ctx.player.rig.setGlow(0);
    this.ctx.cam.kick(2 + k * 4);
    return { shot: { ...base, speed: 30 + (d.speed - 30) * k, radius: 0.3 + (d.radius - 0.3) * k, pierce: k >= 1, turn: k >= 1 ? 0 : 1.2 }, damage: def.damage * (1 + d.gain * k), posture: def.posture * (1 + d.gain * k) };
  }

  // ───────────── E ─────────────
  /** Trả về thời gian người chơi bận, 0 là binh khí này dùng Lăng Ba Vi Bộ gốc. */
  dash(yaw: number, aimed: boolean): number {
    const { player, engine, cam, vfx } = this.ctx;
    if (this.id === 'kiem') return 0;
    player.cancelAttack();
    const time = this[`dash_${this.id}`](yaw, aimed);
    vfx.dust(player.pos.x, player.pos.y, player.pos.z, 8, 1.6, DUSTY, 0.3);
    this.ctx.sound('dash');
    engine.rushBlur(0.7); cam.kick(7);
    return time;
  }
  /** Lao đi một quãng, quét trúng ai thì gọi `onHit`. Chiêu Q của từng nhân vật cũng mượn. */
  go(o: Pick<Rush, 'time' | 'dist' | 'yaw'> & Partial<Rush>): void { this.rush = { t: 0, moved: 0, ghostT: 0, width: 0, color: this.hot, hit: new Set(), onHit: null, onStep: null, onEnd: null, ...o }; }
  safe(t: number): void { const { player } = this.ctx; player.invuln = Math.max(player.invuln, t); }
  private mulE(): number { return this.ctx.player.powerOf('dash'); }

  /** Độc Long Xuyên Tâm: kẻ bị xiên đi theo mũi thương tới cuối đường. */
  private dash_thuong(yaw: number, aimed: boolean): number {
    const { player, combat, spells, vfx } = this.ctx, a = A.thuong.charge, m = a.damage * this.mulE(), caught: Enemy[] = [];
    if (aimed) player.yaw = yaw; else player.aimAssist(12);
    this.safe(a.iframes);
    player.rig.play('thrust', 0.06, a.time, 0.2);
    const from = player.center(new THREE.Vector3()), s = Math.sin(player.yaw), c = Math.cos(player.yaw), to = from.clone().add(new THREE.Vector3(s * (a.distance + 2), 0, c * (a.distance + 2)));
    spells.dragon(from.clone().add(new THREE.Vector3(-s, 0, -c)), to, 0.8, this.hot, a.time * 1.5);
    this.go({
      time: a.time, dist: a.distance, yaw: player.yaw, width: a.width,
      onHit: (e) => { combat.strike(player, e, S.skewer, m, e.center(new THREE.Vector3())); if (e.alive && !e.remote && !e.guided && !e.def.boss) caught.push(e); },
      onStep: (dx, dz) => { for (const e of caught) if (e.alive) { e.moveBy(dx, dz); e.push.set(0, 0, 0); } },
      onEnd: () => { const x = player.pos.x + s * 1.6, z = player.pos.z + c * 1.6; vfx.ring(x, player.pos.y, z, 2, this.hot, 0.35); this.ctx.sound('slashHeavy'); this.ctx.cam.shake(0.25); },
    });
    return a.time + 0.08;
  }
  /** Man Ngưu Chàng: húc trúng Boss hoặc người thì dừng tại đó. */
  private dash_trong(yaw: number, aimed: boolean): number {
    const { player, combat, vfx, cam } = this.ctx, a = A.trong.charge, m = a.damage * this.mulE();
    if (aimed) player.yaw = yaw; else player.aimAssist(10);
    player.rig.playFor('dash', a.time + 0.18);
    this.go({
      time: a.time, dist: a.distance, yaw: player.yaw, width: a.width, color: GOLD,
      onHit: (e) => { combat.strike(player, e, S.bull, m, e.center(new THREE.Vector3())); cam.shake(0.45); this.ctx.sound('slam', undefined, 0.7); vfx.ring(e.pos.x, e.pos.y, e.pos.z, 2, GOLD, 0.35); return e.remote || e.def.boss; },
      onStep: () => vfx.dust(player.pos.x, player.pos.y, player.pos.z, 3, 2, DUSTY, 0.4),
    });
    return a.time + 0.05;
  }
  /** Ảnh Bộ: hiện ra sau lưng mục tiêu. */
  private dash_song(yaw: number, aimed: boolean): number {
    const { player, combat, vfx, engine, collision } = this.ctx, a = A.song.blink, foe = (aimed ? (player.yaw = yaw, player.aimAssist(a.range, yaw, 0.7)) : player.aimAssist(a.range, undefined, 1.6)) as Enemy | null, m = a.damage * this.mulE();
    this.safe(a.iframes);
    vfx.ghost(player.rig, this.hot, 0.5); vfx.aura(player.pos, this.hot, 14, 0.8, false);
    if (!foe || !collision.lineClear(player.pos.x, player.pos.z, foe.pos.x, foe.pos.z)) {
      if (aimed) player.yaw = yaw;
      player.rig.playFor('dash', 0.3);
      this.go({ time: 0.16, dist: 6, yaw: player.yaw, width: 1.1, onHit: (e) => { combat.strike(player, e, S.blink, m, e.center(new THREE.Vector3())); } });
      return 0.2;
    }
    const gap = foe.radius + player.radius + 0.55, x = foe.pos.x - Math.sin(foe.yaw) * gap, z = foe.pos.z - Math.cos(foe.yaw) * gap;
    player.moveBy(x - player.pos.x, z - player.pos.z);
    player.prev.copy(player.pos);
    player.yaw = player.prevYaw = player.yawTo(foe.pos);
    player.rig.play('doubleStab', a.delay, 0.08, 0.18);
    vfx.ring(player.pos.x, player.pos.y, player.pos.z, 1.2, this.hot, 0.3);
    this.kit.after(a.delay, () => { if (!foe.alive) return; const p = foe.center(new THREE.Vector3()); vfx.impact(p, this.hot, 1.6, engine.camera, 0.18); this.ctx.sound('slashHeavy'); combat.strike(player, foe, S.blink, m * (this.behind(foe) ? A.song.back : 1), p); }, true);
    return a.delay + 0.16;
  }
  /** Phản Bộ Liên Xạ: lùi (hoặc nhảy theo hướng đang giữ) mà mặt vẫn nhìn địch. */
  private dash_cung(yaw: number, aimed: boolean): number {
    const { player, skills } = this.ctx, a = A.cung.hop, m = a.damage * this.mulE();
    skills.takeAim(16);
    this.safe(a.iframes);
    player.vy = a.rise; player.grounded = false;
    player.rig.play('bowShot', a.first, a.count * a.interval, 0.14);
    this.go({ time: a.time, dist: a.distance, yaw: aimed ? yaw : player.yaw + Math.PI });
    this.shots(a.count, a.first, a.interval, { type: 'arrow', count: 1, spread: 0, speed: 32, life: 0.65, radius: 0.36, turn: 2.4 }, S.hop, m);
    return a.time;
  }
  /** Súc Địa Thành Thốn: có địch ở sát thì lùi ra, không thì tiến tới. */
  private dash_truong(yaw: number, aimed: boolean): number {
    const { player, combat, spells, vfx } = this.ctx, a = A.truong.blink, m = a.damage * this.mulE(), c = this.hot, x = player.pos.x, y = player.pos.y, z = player.pos.z;
    const foe = player.aimAssist(9), w = aimed ? yaw : foe ? player.yaw + Math.PI : player.yaw;
    this.safe(a.iframes);
    vfx.ghost(player.rig, c, 0.55); spells.pillar(x, y, z, 0.7, 4, c, 0.35);
    spells.rune(x, z, a.radius, c, a.fuse + 0.12);
    player.moveBy(Math.sin(w) * a.distance, Math.cos(w) * a.distance);
    player.prev.copy(player.pos);
    if (foe) player.yaw = player.yawTo(foe.pos); else player.yaw = w;
    player.prevYaw = player.yaw;
    player.rig.playFor('seal', 0.34);
    spells.pillar(player.pos.x, player.pos.y, player.pos.z, 0.7, 4, c, 0.35); vfx.aura(player.pos, c, 18, 1, true);
    this.kit.after(a.fuse, () => { combat.shockwave(x, z, a.radius, c, 0.5); spells.pillar(x, y, z, a.radius * 0.5, 5, c, 0.4); vfx.sparks(new THREE.Vector3(x, y + 0.8, z), c, 26, 9); this.ctx.sound('slam', new THREE.Vector3(x, y, z), 0.8); combat.blast(player, x, z, a.radius, S.leave, m); });
    return 0.2;
  }
  /** Phi Yến Hồi Toàn: lưỡi đao bay hết đường thì bật ngược về chỗ người ném. */
  private dash_phi(yaw: number, aimed: boolean): number {
    const { player, skills, projectiles } = this.ctx, a = A.phi.dash, m = a.damage * this.mulE(), c = this.hot;
    skills.takeAim(12);
    this.side = -this.side;
    this.safe(a.iframes);
    player.rig.playFor('spin', a.time + 0.14);
    this.go({ time: a.time, dist: a.distance, yaw: aimed ? yaw : player.yaw + (this.side * Math.PI) / 2 });
    this.kit.after(0.07, () => {
      skills.keepAim();
      const w = player.yaw, from = new THREE.Vector3(player.pos.x + Math.sin(w) * 0.7, player.pos.y + 1.1, player.pos.z + Math.cos(w) * 0.7), blade = { type: 'knife' as const, src: player, speed: a.speed, radius: a.radius, spec: S.boomerang, mul: m, color: c, pierce: true };
      projectiles.fire({ ...blade, from, yaw: w, life: a.life, onEnd: (p) => { const back = Math.atan2(player.pos.x - p.x, player.pos.z - p.z), far = Math.hypot(player.pos.x - p.x, player.pos.z - p.z); projectiles.fire({ ...blade, from: p.clone(), yaw: back, life: Math.min(1, far / a.speed) }); this.ctx.sound('slash', p, 0.6); } });
      this.ctx.sound('slashHeavy');
    });
    return a.time;
  }
  private side = 1;

  /** Bắn lần lượt nhiều phát về mục tiêu đã ngắm. */
  private shots(n: number, first: number, gap: number, p: ProjectileSpec, s: StrikeSpec, mul: number, breaks = false): void { for (let i = 0; i < n; i++) this.kit.after(first + i * gap, () => this.ctx.skills.scatter(p, s, mul), breaks && i === 0); }

  // ───────────── R ─────────────
  /** Trả về false nếu binh khí này dùng Vạn Kiếm Quy Tông gốc. */
  ultimate(): boolean {
    if (this.id === 'kiem') return false;
    const { cam, engine, world } = this.ctx;
    this[`swords_${this.id}`](this.ctx.player.powerOf('swords'));
    this.ctx.sound('summon');
    world.flash(0.2); cam.kick(8); engine.slowMotion(0.16, 0.65);
    return true;
  }
  /** Long Đảm Phá Trận. */
  private swords_thuong(power: number): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = A.thuong.plant, c = this.hot, m = a.damage * power;
    this.kit.cast('slam', a.delay + 0.5, true);
    this.safe(a.delay * 0.6);
    const x = player.pos.x, z = player.pos.z;
    spells.rune(x, z, a.step * a.rings + 0.6, c, a.delay + a.rings * a.interval + 0.4); cam.pull(1.35, 1.1);
    for (let k = 0; k < a.rings; k++) this.kit.after(a.delay + k * a.interval, () => {
      const r = a.step * (k + 1), n = 6 + k * 4;
      for (let i = 0; i < n; i++) { const w = ((i + k * 0.5) / n) * TAU, p = this.at(x + Math.cos(w) * r, z + Math.sin(w) * r); spells.launch(-1, p.clone().setY(p.y - 2.2), new THREE.Vector3(p.x + Math.cos(w) * 0.5, p.y + 2, p.z + Math.sin(w) * 0.5), 0.14, c, null, 0, 1.5); }
      combat.shockwave(x, z, r, c, 0.6);
      this.ctx.sound(k ? 'swordFall' : 'slam', undefined, 0.9); cam.shake(0.34);
      // Mỗi kẻ chỉ dính vòng chạm tới mình, đứng sát thì dính cả vòng đầu
      for (const e of [...this.ctx.enemies]) if (e.alive) { const d = Math.hypot(e.pos.x - x, e.pos.z - z); if (d < r + e.radius + STANCE_GAP) combat.strike(player, e, S.plant, m, e.center(new THREE.Vector3())); }
      vfx.dust(x, this.at(x, z).y, z, 16, r * 1.5, DUSTY, 0.6);
    }, k === 0);
  }
  /** Khai Sơn Kích. */
  private swords_trong(power: number): void {
    const { player, spells, vfx, cam, combat, world } = this.ctx, a = A.trong.leap, at = this.kit.spot(a.range, 6);
    this.kit.cast('leapSlam', a.delay + 0.45, true);
    this.safe(a.delay + 0.05);
    const gap = Math.max(0, Math.hypot(at.x - player.pos.x, at.z - player.pos.z) - 0.9), dir = Math.atan2(at.x - player.pos.x, at.z - player.pos.z), steps = 18;
    spells.rune(at.x, at.z, a.outer, GOLD, a.delay + 0.2); this.ctx.sound('jump'); vfx.dust(player.pos.x, player.pos.y, player.pos.z, 16, 2.6, DUSTY, 0.4); cam.pull(1.35, 1);
    for (let i = 0; i < steps; i++) this.kit.after(0.07 + (i * (a.delay - 0.1)) / steps, () => { player.moveBy((Math.sin(dir) * gap) / steps, (Math.cos(dir) * gap) / steps); if (i % 4 === 0) vfx.ghost(player.rig, GOLD, 0.3); });
    this.kit.after(a.delay, () => {
      const { x, y, z } = player.pos;
      combat.shockwave(x, z, a.outer, GOLD, 1); vfx.ring(x, y, z, a.inner, this.hot, 0.5); spells.pillar(x, y, z, a.inner * 0.7, 7, GOLD, 0.5); vfx.dust(x, y, z, 40, 8, DUSTY, 1);
      for (let i = 0; i < 12; i++) { const u = (i / 12) * TAU + 0.2, r = i % 2 ? a.outer * 0.85 : a.inner; spells.shard(x + Math.cos(u) * r, z + Math.sin(u) * r, i % 2 ? 1.1 : 1.8, GOLD, 0.7); }
      this.ctx.sound('slam', undefined, 1.3); this.ctx.sound('thunder', undefined, 0.35); cam.shake(0.95); world.flash(0.25);
      combat.blast(player, x, z, a.outer, S.slam, a.damage * power); combat.blast(player, x, z, a.inner, S.core, a.core * power);
    });
  }
  /** Vô Ảnh Loạn Vũ. */
  private swords_song(power: number): void {
    const { player, vfx, spells, combat, cam, engine } = this.ctx, a = A.song.dance, c = this.hot, at = this.kit.spot(a.range, 3), total = a.first + a.hits * a.interval;
    this.kit.cast('spin', total + 0.25, true);
    this.safe(total + 0.1);
    vfx.ghost(player.rig, c, 0.6); cam.pull(1.2, total);
    for (let i = 0; i < a.hits; i++) this.kit.after(a.first + i * a.interval, () => {
      const foes = this.kit.targets(a.range), e = foes.length ? foes[i % foes.length] : null, last = i === a.hits - 1, w = i * 2.4 + 0.6, o = e ? e.pos : this.at(at.x, at.z), r = (e?.radius ?? 0.4) + player.radius + 0.6;
      vfx.ghost(player.rig, c, 0.4);
      player.moveBy(o.x + Math.cos(w) * r - player.pos.x, o.z + Math.sin(w) * r - player.pos.z); player.prev.copy(player.pos);
      player.yaw = player.prevYaw = Math.atan2(o.x - player.pos.x, o.z - player.pos.z);
      player.rig.play(last ? 'doubleStab' : i % 2 ? 'slash2' : 'slash1', 0.02, a.interval * 0.8, last ? 0.25 : 0.03, 0.03);
      const p = e ? e.center(new THREE.Vector3()) : new THREE.Vector3(o.x, player.pos.y + 1, o.z), k = 1.7;
      spells.launch(-1, new THREE.Vector3(p.x + Math.cos(w + 1) * k, p.y + 0.6, p.z + Math.sin(w + 1) * k), new THREE.Vector3(p.x - Math.cos(w + 1) * k, p.y - 0.4, p.z - Math.sin(w + 1) * k), 0.1, c, null, 0, 0.9);
      vfx.impact(p, c, last ? 2.4 : 1.4, engine.camera, 0.16);
      this.ctx.sound(last ? 'slashHeavy' : 'slash', undefined, 0.8, i);
      if (e) combat.strike(player, e, last ? S.danceLast : S.dance, (last ? a.last : a.damage) * power, p); else combat.blast(player, p.x, p.z, 1.5, S.dance, a.damage * power);
      if (last) { combat.shockwave(p.x, p.z, 2.6, c, 0.5); cam.shake(0.4); }
    });
  }
  /** Lạc Tinh Tiễn Vũ. */
  private swords_cung(power: number): void {
    const { player, spells, combat, projectiles, cam } = this.ctx, a = A.cung.rain, at = this.kit.spot(a.range, 7), c = this.hot, m = a.damage * power;
    this.kit.cast('bowShot', 0.62, true);
    spells.sigil(player.center(new THREE.Vector3()).add(new THREE.Vector3(0, 3.6, 0)), player.yaw, 1.5, c, 0.9); cam.pull(1.4, a.first + a.count * a.interval);
    this.kit.after(0.18, () => { for (let i = 0; i < 4; i++) projectiles.fire({ type: 'arrow', ghost: true, src: player, from: player.center(new THREE.Vector3()), yaw: player.yaw + (i - 1.5) * 0.12, pitch: 1.2, speed: 34, life: 0.4, radius: 0.3, spec: S.rain, mul: 0, color: c }); this.ctx.sound('bow'); }, true);
    for (let i = 0; i < a.count; i++) this.kit.after(a.first + i * a.interval, () => {
      // Vòng pháp trận vẽ lại từng đoạn để người trong đội cũng thấy đủ ba giây
      if (i % 9 === 0) spells.rune(at.x, at.z, a.radius, c, Math.min(1.7, (a.count - i) * a.interval + 0.2));
      for (let k = 0; k < 2; k++) { const w = i * 2.4 + k * 2.9, r = a.radius * Math.sqrt((i * 0.37 + k * 0.51) % 1), x = at.x + Math.cos(w) * r, z = at.z + Math.sin(w) * r, y = this.ctx.collision.heightAt(x, z); projectiles.fire({ type: 'arrow', ghost: true, src: player, from: new THREE.Vector3(x - Math.sin(player.yaw) * 1.6, y + 9, z - Math.cos(player.yaw) * 1.6), yaw: player.yaw, pitch: -1.39, speed: 32, life: 0.4, radius: 0.3, spec: S.rain, mul: 0, color: c }); this.ctx.vfx.ring(x, y, z, 0.7, c, 0.25); }
      if (i % 3 === 0) this.ctx.sound('bow', this.at(at.x, at.z), 0.45);
      for (const e of [...this.ctx.enemies]) if (e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < a.radius + e.radius) { if (!e.remote) this.kit.chillFor(e); combat.strike(player, e, S.rain, m, e.center(new THREE.Vector3())); }
    });
  }
  /** Thái Cực Đồ. Người chơi khác không bị hút, chỉ chịu phần nổ. */
  private swords_truong(power: number): void {
    const { player, spells, vfx, combat, cam, world } = this.ctx, a = A.truong.taiji, at = this.kit.spot(a.range, 6), c = this.hot;
    this.kit.cast('summon', 0.8, true);
    const end = a.first + a.count * a.interval;
    spells.rune(at.x, at.z, a.radius, YANG, end); spells.rune(at.x, at.z, a.radius * 0.55, YIN, end); cam.pull(1.4, end + 0.4);
    for (let i = 0; i < a.count; i++) this.kit.after(a.first + i * a.interval, () => {
      const k = 1 - i / a.count, r = a.radius * (0.35 + 0.6 * k), y = this.at(at.x, at.z).y;
      for (const [s, col] of [[0, YANG], [Math.PI, YIN]] as const) { const w = i * 0.75 + s, p = this.at(at.x + Math.cos(w) * r, at.z + Math.sin(w) * r); spells.pillar(p.x, p.y, p.z, 0.6, 3.6, col, a.interval * 2); vfx.particle(p.x, p.y + 1, p.z, -Math.sin(w) * 5, 0.5, Math.cos(w) * 5, c, 0.09, 0.5, 0, 0, true, 1.6); }
      vfx.ring(at.x, y, at.z, a.radius * k + 0.4, i % 2 ? YIN : YANG, 0.35);
      if (i % 2 === 0) this.ctx.sound('wave', this.at(at.x, at.z), 0.5);
      for (const e of [...this.ctx.enemies]) { if (!e.alive || e.remote) continue; const dx = at.x - e.pos.x, dz = at.z - e.pos.z, far = Math.hypot(dx, dz); if (far < a.radius * 1.5 && far > 0.5) { const q = (a.pull * (e.def.boss ? 0.15 : 1)) / far; e.push.x += dx * q; e.push.z += dz * q; } if (far < a.radius + e.radius) combat.strike(player, e, S.pull, a.tick * power, e.center(new THREE.Vector3())); }
    }, i === 0);
    this.kit.after(end, () => {
      const y = this.at(at.x, at.z).y;
      combat.shockwave(at.x, at.z, a.radius, c, 1); spells.pillar(at.x, y, at.z, a.radius * 0.5, 9, c, 0.6); spells.dome(at.x, y + 0.4, at.z, a.radius * 0.8, YANG, 0.4); vfx.sparks(new THREE.Vector3(at.x, y + 1, at.z), c, 46, 11, 0.07);
      this.ctx.sound('slam', undefined, 1.1); this.ctx.sound('thunder', undefined, 0.4); cam.shake(0.7); world.flash(0.25);
      combat.blast(player, at.x, at.z, a.radius, S.taiji, a.damage * power);
    });
  }
  /** Vạn Nhận Quy Lưu: đao ảnh hiện sau lưng địch rồi bay về tay, đao thật trên đất bay cùng. */
  private swords_phi(power: number): void {
    const { player, projectiles, vfx, cam, spells } = this.ctx, a = A.phi.recall, at = this.kit.spot(13, 6), c = this.hot, m = a.damage * power * (at.e?.remote ? 2.6 : 1);
    this.kit.cast('summon', 0.75, true);
    spells.rune(player.pos.x, player.pos.z, 2.4, c, 0.9); vfx.aura(player.pos, c, 24, 1.8, true); cam.pull(1.35, 1.1);
    const w0 = Math.atan2(at.x - player.pos.x, at.z - player.pos.z), far = Math.hypot(at.x - player.pos.x, at.z - player.pos.z) + 3.5, list: THREE.Vector3[] = this.knives.takeAll().map((p) => p.setY(p.y + 0.9));
    for (let i = 0; i < a.count; i++) { const w = w0 + ((i / (a.count - 1)) - 0.5) * (i % 2 ? 0.5 : 1.3); list.push(this.at(player.pos.x + Math.sin(w) * far, player.pos.z + Math.cos(w) * far, 0.8 + (i % 3) * 0.35)); }
    for (const p of list) vfx.sparks(p, c, 3, 2, 0.05);
    list.forEach((p, i) => this.kit.after(a.first + i * a.interval, () => {
      // Lượn qua mục tiêu rồi mới về tay
      const e = at.e?.alive ? at.e.pos : null, aim = e && i % 3 ? e : player.pos, yaw = Math.atan2(aim.x - p.x, aim.z - p.z), d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      projectiles.fire({ type: 'knife', src: player, from: p, yaw, speed: a.speed, life: d / a.speed + 0.05, radius: a.radius, spec: S.recall, mul: m, color: c, pierce: true });
      if (i % 3 === 0) this.ctx.sound('slash', p, 0.6, i);
    }, i === 0));
  }

  // ───────────── Q ─────────────
  /** Thất Thám Bàn Xà: bảy nhát đâm, mỗi nhát lệch một góc. */
  flurry(): void {
    const { player, cam } = this.ctx, a = A.thuong.flurry, m = WAVE.damage * a.damage * player.powerOf('wave'), total = a.first + a.count * a.interval; let out = false;
    player.aimAssist(9);
    player.beginCast(total + 0.14);
    player.rig.setGlow(3);
    for (let i = 0; i < a.count; i++) this.kit.after(a.first + i * a.interval, () => {
      // Bị ngắt trước nhát đầu thì mất cả chiêu
      if (i && !out) return; out = true;
      // Đâm từ giữa ra hai bên, nhát cuối quay lại chính giữa
      const k = i === a.count - 1 ? 0 : ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / 3, w = player.yaw + k * a.fan * 0.5;
      player.rig.play('thrust', 0.02, a.interval * 0.9, i === a.count - 1 ? 0.2 : 0.02, 0.02);
      // Người thật chỉ dính nhát cuối: dồn vào nhát đầu thì ra sau 0.14 giây, không ai né kịp
      this.skewer(w, a.reach, a.width, S.flurry, m, 1.1, i === a.count - 1 ? m * a.count * 0.75 : 0);
      // Mỗi mũi thương là một lần rắn mổ, xòe hai bên và cao thấp xen kẽ để đếm được từng con
      const { x, z } = player.pos, y = player.pos.y + player.liftY + 1.25 + (i % 3 - 1) * 0.4, sn = Math.sin(w), cs = Math.cos(w), side = k * 1.5, last = i === a.count - 1;
      this.ctx.spells.forms.show('viper', new THREE.Vector3(x + sn * 1.2 + cs * side * 0.5, y, z + cs * 1.2 - sn * side * 0.5), new THREE.Vector3(x + sn * a.reach + cs * side, y + 0.1, z + cs * a.reach - sn * side), last ? 2.1 : 1.35, last ? 0.34 : 0.2, AMBER);
      this.ctx.sound('slash', undefined, 0.6, i); if (i === a.count - 1) { cam.kick(4); player.rig.setGlow(0); }
    }, i === 0);
  }
  /** Mũi thương khí đâm thẳng theo hướng yaw, trúng mọi kẻ trên đường.
   *  `duel` là hệ số lên người chơi khác: họ có khoảng miễn thương sau mỗi lần trúng, nên chiêu nhiều nhát phải dồn lực vào một nhát. */
  private skewer(yaw: number, reach: number, width: number, s: StrikeSpec, mul: number, scale: number, duel = mul): void {
    const { player, combat, spells, vfx, collision } = this.ctx, sn = Math.sin(yaw), cs = Math.cos(yaw), x = player.pos.x, z = player.pos.z, y = player.pos.y + player.liftY + 1.15, tx = x + sn * reach, tz = z + cs * reach;
    spells.launch(-1, new THREE.Vector3(x + sn * 0.6, y, z + cs * 0.6), new THREE.Vector3(tx, y, tz), 0.075 + reach * 0.006, this.hot, null, 0, scale);
    vfx.sparks(new THREE.Vector3(x + sn * reach * 0.8, y, z + cs * reach * 0.8), this.hot, 5, 6);
    for (const e of [...this.ctx.enemies]) if (e.alive && distToSegment(e.pos.x, e.pos.z, x, z, tx, tz) < width + e.radius && (!e.remote || duel) && collision.lineClear(x, z, e.pos.x, e.pos.z)) combat.strike(player, e, s, e.remote ? duel : mul, e.center(new THREE.Vector3()));
  }
  /** Biến chiêu của Q. Trả về false thì MoveSystem ra bản mặc định. `step` là lướt ngang. */
  move(id: MoveId, step: (dist: number, time: number) => void): boolean {
    const { player, skills, cam, vfx, combat, spells, projectiles } = this.ctx, power = player.powerOf('wave'), c = this.hot;
    if (this.id === 'thuong' && (id === 'waveBack' || id === 'comboWave')) {
      const heavy = id === 'comboWave', a = heavy ? A.thuong.heaven : A.thuong.lance, wait = heavy ? 0.3 : 0.24;
      player.aimAssist(a.reach + 2, heavy ? undefined : cam.yaw);
      player.beginCast(heavy ? 0.62 : 0.52, heavy);
      if (!heavy) { this.safe(0.3); this.go({ time: 0.22, dist: 3.4, yaw: player.yaw + Math.PI }); this.ctx.sound('dash'); }
      player.rig.play('thrust', wait, 0.14, 0.2); player.rig.setGlow(heavy ? 5 : 3);
      this.kit.after(wait, () => {
        this.skewer(player.yaw, a.reach, a.width, heavy ? S.lanceHeaven : S.lance, a.damage * power, heavy ? 4.4 : 2.4);
        spells.sigil(this.at(player.pos.x + Math.sin(player.yaw), player.pos.z + Math.cos(player.yaw), 1.2), player.yaw, heavy ? 1.6 : 1, c, 0.4);
        this.ctx.sound('wave', undefined, heavy ? 1.2 : 0.9); cam.shake(heavy ? 0.45 : 0.22); cam.kick(heavy ? 7 : 4); player.rig.setGlow(0);
      }, true);
      return true;
    }
    if (this.id === 'trong' && id === 'waveBack') {
      const a = A.trong.quake, x = player.pos.x, z = player.pos.z;
      player.aimAssist(6, cam.yaw); player.beginCast(0.6, true); this.safe(0.36); player.rig.play('slam', 0.16, 0.1, 0.3); player.rig.setGlow(3);
      this.kit.after(0.16, () => {
        combat.shockwave(x, z, a.radius, GOLD, 0.8); for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU; spells.shard(x + Math.cos(w) * a.radius * 0.7, z + Math.sin(w) * a.radius * 0.7, 1.1, GOLD, 0.5); }
        this.ctx.sound('slam'); combat.blast(player, x, z, a.radius, S.quake, a.damage * power); player.rig.setGlow(0);
        player.vy = 3.6; player.grounded = false; this.go({ time: 0.34, dist: 4.2, yaw: player.yaw + Math.PI });
      }, true);
      return true;
    }
    if (!player.arms.shots || (id !== 'waveFwd' && id !== 'waveSide')) return false;
    // Tiến + Q và Ngang + Q của ba binh khí đánh xa
    skills.takeAim(16);
    if (id === 'waveSide') { player.beginCast(0.42); step(MOVE.sideStep.distance + 0.9, MOVE.sideStep.time); this.ctx.sound('dash', undefined, 0.7); }
    const side = id === 'waveSide';
    if (this.id === 'cung') {
      const a = A.cung.chain, b = A.cung.side;
      if (side) { player.rig.play('bowShot', 0.12, 0.1, 0.16); this.kit.after(0.13, () => skills.scatter({ type: 'arrow', count: b.count, spread: 0.5, speed: 27, life: 0.8, radius: 0.36, turn: 6 }, S.shift, b.damage * power), true); }
      else { const end = a.first + a.count * a.interval; player.beginCast(end + 0.12); player.rig.play('bowShot', a.first, a.count * a.interval, 0.14); this.shots(a.count, a.first, a.interval, { type: 'arrow', count: 1, spread: 0, speed: 34, life: 0.62, radius: 0.36, turn: 2 }, S.chain, a.damage * power, true); }
    } else if (this.id === 'truong') {
      const b = A.truong.side, a = A.truong.pillars;
      if (side) { player.rig.play('seal', 0.12, 0.1, 0.18); this.kit.after(0.13, () => skills.scatter({ type: 'orb', count: b.count, spread: 1.7, speed: 14, life: 1.3, radius: 0.42, turn: 6 }, S.orbs, b.damage * power), true); }
      else {
        player.beginCast(0.55); player.rig.play('waveCast', a.first, 0.12, 0.24);
        const x = player.pos.x, z = player.pos.z, w = player.yaw;
        for (let i = 0; i < a.count; i++) this.kit.after(a.first + i * a.interval, () => { const d = 1.8 + i * a.step, p = this.at(x + Math.sin(w) * d, z + Math.cos(w) * d); spells.pillar(p.x, p.y, p.z, 0.75, 3 + i * 0.4, c, 0.42); vfx.ring(p.x, p.y, p.z, a.radius, c, 0.35); vfx.sparks(p.clone().setY(p.y + 0.4), c, 10, 6); this.ctx.sound('hitHeavy', p, 0.45); cam.shake(0.12); combat.blast(player, p.x, p.z, a.radius, S.pillar, a.damage * power); }, i === 0);
      }
    } else {
      const b = A.phi.ring, a = A.phi.needle;
      player.rig.play('spin', 0.1, 0.14, 0.18);
      if (side) this.kit.after(0.12, () => { skills.scatter({ type: 'knife', count: b.count, spread: (TAU * (b.count - 1)) / b.count, speed: 20, life: 0.34, radius: 0.36 }, S.ring, b.damage * power); }, true);
      else {
        player.beginCast(0.45);
        this.kit.after(0.12, () => {
          skills.keepAim(); const w = player.yaw;
          for (let i = 0; i < a.count; i++) { const o = (i - (a.count - 1) / 2) * a.gap; projectiles.fire({ type: 'knife', src: player, from: new THREE.Vector3(player.pos.x + Math.sin(w) * 0.8 - Math.cos(w) * o, player.pos.y + player.liftY + 1.15, player.pos.z + Math.cos(w) * 0.8 + Math.sin(w) * o), yaw: w, speed: 30, life: 0.5, radius: 0.42, spec: S.needle, mul: a.damage * power * 0.62, color: c, pierce: true }); }
          this.ctx.sound('slashHeavy'); cam.kick(3);
        }, true);
      }
    }
    return true;
  }
  private at(x: number, z: number, up = 0): THREE.Vector3 { return new THREE.Vector3(x, this.ctx.collision.heightAt(x, z) + up, z); }

  update(dt: number): void {
    this.clock += dt;
    if (this.flurryN && (this.flurryT -= dt) <= 0) { this.flurryN--; this.flurryT = 0.35; }
    if (this.pulled && !this.ctx.player.attack) this.pulled = 0;
    this.knives.update(dt);
    if (this.id === 'phi' && this.ctx.player.alive) this.pick();
    const r = this.rush;
    if (!r) return;
    const { player, vfx, enemies } = this.ctx;
    r.t += dt;
    const k = clamp01(r.t / r.time), want = r.dist * (1 - (1 - k) ** 1.6), step = want - r.moved, x0 = player.pos.x, z0 = player.pos.z;
    r.moved = want;
    player.moveBy(Math.sin(r.yaw) * step, Math.cos(r.yaw) * step);
    r.onStep?.(player.pos.x - x0, player.pos.z - z0);
    let stop = k >= 1;
    if (r.width) for (const e of [...enemies]) {
      if (!e.alive || r.hit.has(e) || distToSegment(e.pos.x, e.pos.z, x0, z0, player.pos.x + Math.sin(r.yaw) * 0.6, player.pos.z + Math.cos(r.yaw) * 0.6) > r.width * 0.5 + e.radius) continue;
      r.hit.add(e);
      if (r.onHit?.(e)) stop = true;
    }
    if ((r.ghostT -= dt) <= 0) { r.ghostT = 0.045; vfx.ghost(player.rig, r.color, 0.4); }
    // Đòn vừa rồi có thể đã khiến mình bị ngắt giữa chừng
    if (stop && this.rush === r) { this.rush = null; r.onEnd?.(); }
  }
}
