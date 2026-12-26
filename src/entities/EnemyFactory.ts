import * as THREE from 'three';
import { COMBAT, CYCLE, ELEMENT_INFO, ENEMIES, LORD, LORD_PHASE2 } from '../core/balance';
import { CAVES, caveFoe } from '../core/cave';
import { clamp, damp, TAU, wrapAngle } from '../core/math';
import type { AttackDef, EnemyDef, EnemyKind, StrikeSpec } from '../core/types';
import type { GuardInput } from '../combat/formulas';
import type { GameContext } from '../game/context';
import { Actor } from './Actor';
import type { RigStyle } from './CharacterRig';
import { ENEMY_STYLES } from './rigStyles';

const RED = new THREE.Color(1, 0.1, 0.05), AMBER = new THREE.Color(1, 0.55, 0.12), ICE = new THREE.Color(0.35, 0.7, 1), STEEL = new THREE.Color(0.75, 0.72, 0.62);
const TRAIL: Record<EnemyKind, THREE.Color> = {
  bandit: new THREE.Color(0.55, 0.46, 0.34), archer: STEEL, assassin: ICE, ironPalm: AMBER, bloodSwordLord: new THREE.Color(1.3, 0.09, 0.05), bloodClone: new THREE.Color(0.8, 0.06, 0.05),
  swordsman: new THREE.Color(0.95, 0.24, 0.18), monk: new THREE.Color(0.95, 0.72, 0.3), iceQueen: ICE, shadowKing: new THREE.Color(0.55, 0.32, 1.1), arrowSage: AMBER, earthSage: AMBER,
  spearman: STEEL, brute: AMBER, witch: new THREE.Color(1, 0.25, 0.5), wraith: new THREE.Color(0.2, 0.9, 0.7), puppet: new THREE.Color(0.5, 0.9, 0.25), windKing: AMBER, ferryman: new THREE.Color(0.2, 0.85, 0.9), snowGeneral: ICE, boneLord: new THREE.Color(0.6, 1, 0.35),
  sandQueen: new THREE.Color(1.1, 0.75, 0.25), flameLord: new THREE.Color(1.3, 0.4, 0.08), thunderSage: new THREE.Color(0.7, 0.5, 1.3), demonPriest: new THREE.Color(1.2, 0.12, 0.35), netherKing: new THREE.Color(0.2, 1.1, 0.7), fallenGod: new THREE.Color(1.2, 0.95, 0.4),
};
/** Tối đa số quái thường được ra đòn cùng lúc, để người chơi luôn có nhịp đọc đòn. */
const MAX_ATTACKERS = 2;
const SHADES = new Set<EnemyKind>(['assassin', 'shadowKing', 'wraith']), RANGED = new Set<EnemyKind>(['archer', 'arrowSage', 'witch', 'demonPriest']);

/** AI kẻ địch: tiếp cận, vờn quanh, chọn đòn theo khoảng cách, cảnh báo và phản ứng trúng đòn. */
export class Enemy extends Actor {
  readonly def: EnemyDef;
  alerted = false;
  /** 0 hiện hình, 1 tàng hình hoàn toàn. */
  stealth = 0;
  /** Xác đã tan hết, Game sẽ dọn. */
  gone = false;
  stoneReward: number;
  protected attacks: AttackDef[];
  protected speedMul = 1;
  protected cooldown = 1;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private strafeT = 0;
  private stealthTarget = 0;
  private flinches = 0;
  private flinchT = 0;
  private deathT = 0;
  private lastAttack = '';
  /** Đã nổi giận ở nửa máu chưa. */
  private raged = false;
  private readonly called: Enemy[] = [];
  /** Những vòng thiên tai đang chờ nổ. */
  private pending: { t: number; run: () => void }[] = [];
  private warn: ((x: number, y: number, z: number, yaw: number) => boolean) | null = null;
  private cancelCircle: (() => void) | null = null;
  private wishX = 0;
  private wishZ = 0;
  protected speed = 0;
  /** Bí Cảnh đi chung: số hiệu chung cho cả đội, mục tiêu đang nhắm, và vị trí trưởng đội báo tới. */
  netId = 0;
  aim: Actor | null = null;
  goal: { x: number; z: number; yaw: number } | null = null;

  constructor(ctx: GameContext, readonly kind: EnemyKind, look?: { def: EnemyDef; style?: RigStyle; trail?: THREE.Color }) {
    const d = look?.def ?? ENEMIES[kind];
    super(ctx, look?.style ?? ENEMY_STYLES[kind], 'enemy', d.radius, d.height, look?.trail ?? TRAIL[kind]);
    this.def = d;
    const c = ctx.cycle;
    this.hp = this.maxHp = Math.round(d.hp * (1 + CYCLE.hp * c));
    this.maxPosture = d.posture;
    this.postureRegen = d.postureRegen;
    this.attackPower = d.attack * (1 + CYCLE.attack * c);
    this.element = d.element;
    this.attacks = d.attacks;
    this.stoneReward = Math.round(d.stones * (1 + CYCLE.stones * c));
    this.cooldown = 0.7 + Math.random() * 1.1;
    if (this.shade && !d.boss) this.stealth = this.stealthTarget = 1;
  }

  private get shade(): boolean { return SHADES.has(this.kind); }
  /** Đang nghe theo máy của trưởng đội: không tự nghĩ, không tự chọn đòn. */
  get guided(): boolean { return !this.remote && this.ctx.cave?.guest === true; }
  /** Người đang bị nhắm tới. Chơi một mình thì luôn là người chơi. */
  protected get prey(): Actor { return this.ctx.cave ? this.ctx.cave.prey(this) : this.ctx.player; }
  /** Trưởng đội báo ra đòn: vung đúng chiêu đó trên máy này, trúng hay không tính tại đây. */
  mimic(id: string): void { const d = this.alive ? this.findAttack(id) : undefined; if (d) { this.attack = null; this.clearWarnings(); this.begin(d); } }
  flinchNow(heavy: boolean): void { if (!this.alive || this.brokenT > 0) return; this.clearWarnings(); this.attack = null; this.hurtT = heavy ? 0.5 : 0.32; this.rig.playFor('hurt', this.hurtT + 0.08); }
  setStealth(on: boolean): void { this.stealthTarget = on ? 1 : 0; }
  get hiding(): boolean { return this.stealthTarget > 0.5; }
  override addPosture(v: number): boolean { if (this.guided) { this.ctx.cave?.press(this, v); return false; } return super.addPosture(v); }
  private follow(dt: number): void {
    const g = this.goal, l = this.loco;
    let v = 0;
    if (g) {
      const dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 6) { this.place(g.x, g.z, g.yaw); }
      else {
        const k = 1 - Math.exp(-(this.attack ? 3.5 : 9) * dt), s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        this.moveBy(dx * k, dz * k);
        v = d * k / dt;
        if (d > 0.05) { l.dirX = (dx * c - dz * s) / d; l.dirZ = (dx * s + dz * c) / d; }
      }
      if (!this.attack && this.brokenT <= 0) this.turnTo(g.yaw, 10, dt);
    }
    l.speed = this.attack || this.hurtT > 0 || v < 0.25 ? damp(l.speed, 0, 10, dt) : damp(l.speed, Math.min(v, this.def.run * 1.3), 8, dt);
    l.grounded = this.grounded; l.vy = this.vy; l.combat = this.alerted;
  }

  alert(): void { if (!this.alerted) { this.alerted = true; if (this.shade) this.ctx.sound('stealth', this.pos); } }
  guardInfo(from: THREE.Vector3): Omit<GuardInput, 'kind'> {
    // Boss chưa nhập trận thì miễn thương: không thể bắn tỉa từ ngoài kết giới
    return { invulnerable: this.invuln > 0 || (this.def.boss && !this.alerted), guarding: this.wantsToBlock(), sincePress: 99, parryWindow: 0, angle: wrapAngle(this.yawTo(from) - this.yaw), canGuard: this.brokenT <= 0 && !this.attack && this.hurtT <= 0 };
  }
  protected wantsToBlock(): boolean { return false; }

  onBroken(): void {
    this.brokenT = COMBAT.brokenTime;
    this.posture = this.maxPosture;
    this.clearWarnings();
    this.attack = null;
    this.stealthTarget = this.stealth = 0;
    this.rig.playFor('broken', COMBAT.brokenTime);
    this.ctx.sound('guardBreak', this.pos);
    this.ctx.vfx.ring(this.pos.x, this.pos.y, this.pos.z, 2.4, AMBER, 0.5);
    this.ctx.engine.hitStop(0.09);
    this.ctx.events.emit('enemyBroken', { enemy: this });
  }
  recoverFromBroken(): void { if (this.guided) this.ctx.cave?.finish(this); this.brokenT = 0; this.posture = 0; this.hurtT = 0.5; this.rig.playFor('hurt', 0.6); this.cooldown = 0.6; }
  onHurt(_from: THREE.Vector3, _damage: number, heavy: boolean): void {
    this.alert();
    if (this.guided) return;
    this.stealthTarget = 0;
    if (this.brokenT > 0) return;
    // Bị khựng quá nhiều lần liên tiếp thì lên bá thể, tránh bị khóa cứng một góc
    this.flinchT = 1.6;
    if (Math.random() > this.def.flinch || this.flinches >= 4 || this.attack?.phase === 'active' || (this.attack && !heavy && this.attack.t > this.attack.windup * 0.6)) return;
    this.flinches++;
    this.ctx.cave?.note(this, 'h', heavy ? 1 : 0);
    this.clearWarnings();
    this.attack = null;
    this.hurtT = heavy ? 0.5 : 0.32;
    this.rig.playFor('hurt', this.hurtT + 0.08);
    this.cooldown = Math.max(this.cooldown, 0.35);
  }
  onDeath(): void {
    this.clearWarnings();
    this.pending.length = 0;
    this.brokenT = 0;
    this.stealth = this.stealthTarget = 0;
    this.deathT = 0.001;
    this.rig.playFor('death', 1.3, true);
    this.ctx.sound('death', this.pos);
    // Báo trước, để sổ tu sĩ chốt số đá thật sự được rơi
    this.ctx.events.emit('enemyDied', { enemy: this });
    this.ctx.stones.burst(this.center(), this.stoneReward);
    // Quân được gọi tan theo chủ
    for (const e of this.called) if (e.alive && !this.guided) { e.stoneReward = 0; e.hp = 0; e.alive = false; e.attack = null; e.onDeath(); }
  }
  clearWarnings(): void {
    this.warn?.(0, 0, 0, NaN);
    this.warn = null;
    this.cancelCircle?.();
    this.cancelCircle = null;
  }

  update(dt: number): void {
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.flinchT = Math.max(0, this.flinchT - dt);
    if (this.flinchT === 0) this.flinches = 0;
    this.stealth = damp(this.stealth, this.stealthTarget, this.stealthTarget > this.stealth ? 3 : 14, dt);
    if (!this.alive) {
      this.deathT += dt;
      this.speed = 0;
      this.loco.speed = 0;
      this.rig.dissolve.value = clamp((this.deathT - 1.5) / 1.1, 0, 1);
      if (this.deathT > 2.7) this.gone = true;
      this.physics(dt);
      return;
    }
    for (let i = this.pending.length - 1; i >= 0; i--) if ((this.pending[i].t -= dt) <= 0) this.pending.splice(i, 1)[0].run();
    if (this.def.rage && !this.raged && this.alerted && this.hp <= this.maxHp * 0.5) this.enrage();
    this.rig.dissolve.value = this.stealth > 0.02 ? this.stealth * 0.93 : 0;
    this.tickPosture(dt);
    if (this.brokenT > 0) {
      this.brokenT -= dt;
      this.posture = this.maxPosture * Math.max(0, this.brokenT / COMBAT.brokenTime);
      if (this.brokenT <= 0) { this.brokenT = 0; this.posture = 0; this.cooldown = 0.5; }
      this.speed = 0;
    } else if (this.hurtT > 0) this.speed = 0;
    else if (this.attack) this.updateAttack(dt);
    else this.think(dt);
    if (this.guided) this.follow(dt); else this.applyMove(dt);
    this.physics(dt);
  }

  private updateAttack(dt: number): void {
    const a = this.attack;
    if (!a) return;
    const p = this.prey;
    this.speed = 0;
    // Bám mục tiêu trong lúc lấy đà rồi khóa hướng, nên né đúng lúc sẽ trượt đòn
    if (a.phase === 'windup' && a.t < a.windup * (a.def.projectile ? 0.82 : 0.7)) this.turnTo(this.yawTo(p.pos), a.def.kind === 'danger' ? 6 : 8, dt);
    this.warn?.(this.pos.x, this.pos.y, this.pos.z, this.yaw);
    const ev = this.tickAttack(dt);
    if (ev === 'active') {
      this.clearWarnings();
      if (a.def.projectile) this.fireProjectiles(a.def);
      else if (!a.def.aoe && a.def.damage > 0) this.ctx.sound(a.def.kind === 'normal' ? 'slash' : 'slashHeavy', this.pos, 0.8);
      this.onAttackActive(a.def);
    } else if (ev === 'recovery' && a.def.next && !this.guided) {
      const n = this.findAttack(a.def.next);
      if (n && p.alive && this.distTo(p.pos) < 6) { this.attack = null; this.begin(n); }
    } else if (ev === 'end') {
      this.cooldown = a.def.cooldown * (0.75 + Math.random() * 0.5) / this.speedMul;
      this.strafeT = 0;
      if (this.shade && !this.guided && Math.random() < (this.def.boss ? 0.45 : 0.75)) this.vanish();
    }
  }
  private findAttack(id: string): AttackDef | undefined { return this.attacks.find((x) => x.id === id) ?? this.def.attacks.find((x) => x.id === id) ?? this.def.rage?.attacks.find((x) => x.id === id); }
  protected onAttackActive(def: AttackDef): void { if (def.storm) this.storm(def); }
  /** Nửa máu: gầm lên, nhanh hơn và thêm đòn. Mỗi máy tự làm theo lượng máu trưởng đội báo tới. */
  private enrage(): void {
    const r = this.def.rage;
    if (!r) return;
    const { vfx, events, cam } = this.ctx, c = ELEMENT_COLOR[this.element];
    this.raged = true; this.speedMul = r.speed; this.attacks = [...this.def.attacks, ...r.attacks];
    this.clearWarnings(); this.attack = null; this.stealthTarget = 0;
    this.brokenT = 0; this.posture = 0; this.hurtT = 1.05; this.invuln = 1.05; this.cooldown = 0.5;
    this.rig.playFor('roar', 1.1);
    events.emit('skill', { id: 'boss', name: r.cry }); this.ctx.sound('roar', this.pos);
    vfx.ring(this.pos.x, this.pos.y, this.pos.z, 7, c, 0.8); vfx.aura(this.pos, c, 50, 2.4, true); cam.shake(0.6);
    if (!this.guided) (r.call ?? []).forEach((k, i) => {
      const a = this.yaw + (i % 2 ? -1 : 1) * (1.4 + (i >> 1) * 0.7), e = this.ctx.spawnEnemy(k, this.pos.x, this.pos.z);
      e.moveBy(Math.sin(a) * 3.2, Math.cos(a) * 3.2); e.alert(); this.called.push(e);
      vfx.ring(e.pos.x, e.pos.y, e.pos.z, 2, c, 0.6); vfx.aura(e.pos, c, 24, 1, true);
    });
  }
  /** Rải vòng cảnh báo quanh người chơi của máy này rồi cho nổ lần lượt, bước ra khỏi vòng là thoát. */
  private storm(def: AttackDef): void {
    const s = def.storm;
    if (!s) return;
    const { player, vfx, collision, combat, spells, cam } = this.ctx, c = ELEMENT_COLOR[this.element];
    const spec: StrikeSpec = { id: def.id, kind: 'danger', damage: s.damage, posture: 0, knockback: 3, hitStop: 0.04, ranged: true };
    for (let i = 0; i < s.count; i++) {
      const a = Math.random() * TAU, r = i % 3 === 0 ? 0.4 : 1.8 + Math.random() * (s.spread - 1.8), delay = s.delay + i * 0.11, p = new THREE.Vector3(player.pos.x + Math.cos(a) * r, 0, player.pos.z + Math.sin(a) * r);
      collision.resolve(p, 0.3);
      p.y = collision.heightAt(p.x, p.z);
      vfx.warnCircle(p.x, p.y, p.z, s.radius, RED, delay);
      this.pending.push({ t: delay, run: () => {
        if (this.kind === 'arrowSage') spells.launch(-1, new THREE.Vector3(p.x + 1.5, p.y + 9, p.z + 1.5), p, 0.1, c, null, 0, 1.5); else spells.shard(p.x, p.z, s.radius * 1.15, c, 0.7);
        vfx.ring(p.x, p.y, p.z, s.radius * 1.15, c, 0.4); vfx.sparks(p.clone().setY(p.y + 0.4), c, 10, 6); vfx.dust(p.x, p.y, p.z, 5, 2, STEEL, 0.4);
        this.ctx.sound(this.kind === 'earthSage' ? 'slam' : 'swordFall', p, 0.6); cam.shake(0.14);
        combat.blast(this, p.x, p.z, s.radius, spec, s.damage);
      } });
    }
  }
  private vanish(): void { this.stealthTarget = 1; this.ctx.sound('stealth', this.pos); this.ctx.vfx.dust(this.pos.x, this.pos.y + 0.5, this.pos.z, 14, 1.4, SMOKE, 0.6); }

  protected begin(def: AttackDef): void {
    this.stealthTarget = 0;
    this.lastAttack = def.id;
    this.ctx.cave?.note(this, 'a', def.id);
    this.yaw = this.attack ? this.yaw : this.yaw + wrapAngle(this.yawTo(this.prey.pos) - this.yaw) * 0.5;
    this.startAttack(def, this.speedMul);
    const { vfx, engine, events } = this.ctx, w = def.windup / this.speedMul, y = this.pos.y;
    const c = this.center();
    if (def.kind === 'danger') {
      events.emit('danger', { actor: this });
      this.ctx.sound('danger', this.pos);
      vfx.impact(c, RED, 2.6, engine.camera, 0.35);
      vfx.flashLight(c.x, c.y, c.z, RED, 34);
    } else if (def.kind === 'heavy') vfx.impact(c, AMBER, 1.7, engine.camera, 0.3);
    if (this.shade) vfx.impact(c, ICE, 1.2, engine.camera, 0.25);
    this.rig.setGlow(def.kind === 'danger' ? 4 : def.kind === 'heavy' ? 2.2 : 0.8);
    if (def.aoe) {
      const d = def.lunge + def.aoe.forward, tx = this.pos.x + Math.sin(this.yaw) * d, tz = this.pos.z + Math.cos(this.yaw) * d;
      this.cancelCircle = vfx.warnCircle(tx, this.ctx.collision.heightAt(tx, tz), tz, def.aoe.radius, def.kind === 'danger' ? RED : AMBER, w + 0.04);
    } else if (def.projectile?.type === 'dart') {
      const n = def.projectile.count;
      if (n === 1) this.warn = vfx.warnLine(this.pos.x, y, this.pos.z, this.yaw, 18, 0.34, RED, w + 0.05);
      else {
        const lines = Array.from({ length: n }, (_, i) => ({ o: (i / (n - 1) - 0.5) * (def.projectile?.spread ?? 0), f: vfx.warnLine(this.pos.x, y, this.pos.z, this.yaw, 14, 0.3, RED, w + 0.05) }));
        this.warn = (a, b, d, yaw) => { for (const l of lines) l.f(a, b, d, yaw + l.o); return true; };
      }
    } else if (def.kind === 'danger') this.warn = vfx.warnLine(this.pos.x, y, this.pos.z, this.yaw, def.lunge + this.rig.weaponLength + 0.6, 1.1, RED, w + 0.05);
    else if (!def.projectile) {
      // Đòn thường và đòn nặng: quạt cho nhát chém, dải cho nhát đâm. Đòn nặng sáng hơn
      const heavy = def.kind === 'heavy', reach = def.lunge + this.rig.weaponLength + 0.6;
      this.warn = /thrust|[sS]tab/.test(def.clip) ? vfx.warnLine(this.pos.x, y, this.pos.z, this.yaw, reach, 0.8, AMBER, w + 0.05)
        : vfx.warnFan(this.pos.x, y, this.pos.z, this.yaw, reach + 0.3, /spin|sweep/.test(def.clip) ? 3.2 : heavy ? 0.95 : 0.7, AMBER, w + 0.05, heavy ? 1 : 0.62);
    }
  }
  private fireProjectiles(def: AttackDef): void {
    const p = def.projectile;
    if (!p) return;
    const { projectiles } = this.ctx, player = this.prey, scale = this.rig.style.scale;
    const from = new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.7, this.pos.y + 1.35 * scale, this.pos.z + Math.cos(this.yaw) * 0.7);
    if (p.type === 'crescent') from.y = this.pos.y + 1.05;
    const d = Math.max(1, this.distTo(player.pos)), pitch = p.type === 'dart' ? clamp(Math.atan2(player.pos.y + player.liftY + 1.05 - from.y, d), -0.6, 0.6) : 0;
    const spec: StrikeSpec = { ...def, ranged: true };
    for (let i = 0; i < p.count; i++) projectiles.fire({ type: p.type, src: this, from, yaw: this.yaw + (p.count > 1 ? (i / (p.count - 1) - 0.5) * p.spread : 0), pitch, speed: p.speed, life: p.life, radius: p.radius, spec, mul: def.damage, color: CRIMSON });
    this.ctx.sound(p.type === 'dart' ? 'bow' : 'wave', this.pos, 0.85);
  }
  protected override limitLunge(d: number): number {
    if (this.attack?.def.kind === 'danger' && !this.attack.def.aoe) return d; // đòn đâm chí mạng xuyên thẳng
    const p = this.prey, gap = this.radius + p.radius + 0.45, dist = this.distTo(p.pos);
    return Math.abs(wrapAngle(this.yawTo(p.pos) - this.yaw)) < 0.9 && dist < gap + d ? Math.max(0, dist - gap) : d;
  }

  protected think(dt: number): void {
    const p = this.prey, d = this.distTo(p.pos);
    this.rig.setGlow(0);
    this.speed = 0;
    if (this.guided) return;
    if (!p.alive) return;
    // Boss chỉ nhập trận khi người chơi bước vào võ đài (Game kích hoạt)
    if (!this.alerted) { if (!this.def.boss && d < this.def.aggro) this.alert(); return; }
    this.cooldown -= dt;
    this.turnTo(this.yawTo(p.pos), 7, dt);
    if (this.cooldown <= 0 && this.tryAttack(d)) return;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 1.6; if (Math.random() < 0.55) this.strafe *= -1; }
    const yaw = this.yawTo(p.pos), fx = Math.sin(yaw), fz = Math.cos(yaw);
    const pref = this.def.preferred + (this.cooldown > 0.4 && !this.def.boss ? 1.5 : 0);
    let fwd = 0, side = 0, sp = this.def.walk;
    if (RANGED.has(this.kind)) {
      const clear = this.ctx.collision.lineClear(this.pos.x, this.pos.z, p.pos.x, p.pos.z);
      if (d < 5.5) { fwd = -1; side = this.strafe * 0.5; sp = this.def.run; }
      else if (d > 13 || !clear) { fwd = 1; side = clear ? 0 : this.strafe; sp = this.def.run; }
      else side = this.strafe;
    } else if (d > pref + 0.7) { fwd = 1; side = this.stealth > 0.5 ? this.strafe * 0.7 : this.strafe * 0.15; sp = d > pref + 2.2 || this.stealth > 0.5 ? this.def.run : this.def.walk; }
    else if (d < pref - 0.8) { fwd = -0.7; side = this.strafe * 0.5; }
    else side = this.strafe * 0.85;
    const l = Math.hypot(fwd, side) || 1;
    this.wishX = (fx * fwd + fz * side) / l;
    this.wishZ = (fz * fwd - fx * side) / l;
    this.speed = sp * this.speedMul;
  }
  private tryAttack(d: number): boolean {
    const { enemies, collision } = this.ctx, player = this.prey;
    if (!this.def.boss && this.kind !== 'bloodClone' && enemies.filter((e) => e !== this && e.attack && !e.def.boss).length >= MAX_ATTACKERS + (this.ctx.cave ? this.ctx.cave.foes.size : 0)) return false;
    const reach = d - player.radius - this.radius * 0.5;
    const list = this.attacks.filter((a) => a.weight > 0 && reach <= a.range && reach >= a.minRange);
    if (!list.length) return false;
    if (list.every((a) => a.projectile) && !collision.lineClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z)) return false;
    // Hạn chế lặp lại một đòn
    const w = (a: AttackDef): number => a.weight * (a.id === this.lastAttack ? 0.35 : 1);
    let r = Math.random() * list.reduce((s, a) => s + w(a), 0);
    const pick = list.find((a) => (r -= w(a)) <= 0) ?? list[0];
    this.begin(pick);
    return true;
  }
  private applyMove(dt: number): void {
    const l = this.loco, target = this.speed;
    l.speed = damp(l.speed, target, 8, dt);
    if (l.speed > 0.05 && (this.wishX || this.wishZ)) {
      const blocked = this.moveBy(this.wishX * l.speed * dt, this.wishZ * l.speed * dt);
      if (blocked && this.strafeT < 1.2) { this.strafe *= -1; this.strafeT = 1.5; }
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      l.dirX = this.wishX * c - this.wishZ * s;
      l.dirZ = this.wishX * s + this.wishZ * c;
    }
    l.grounded = this.grounded;
    l.vy = this.vy;
    l.combat = this.alerted;
  }
}

/** Boss cuối: hai giai đoạn, huyết nguyệt, phân thân, mưa huyết kiếm và đòn chí mạng. */
export class BloodSwordLord extends Enemy {
  phase: 1 | 2 = 1;
  private transition = 0;
  private roared = false;
  private cloneCd = 0;
  private blocks = 0;
  private blockWindow = 0;

  protected override wantsToBlock(): boolean {
    // Tự đỡ một phần đòn khi đang thủ thế; đỡ đủ ba lần thì phản kích ngay
    if (this.blockWindow <= 0 && Math.random() < 0.34) this.blockWindow = 0.9;
    if (this.blockWindow <= 0) return false;
    this.loco.guard = true;
    if (++this.blocks >= 3) { this.blocks = 0; this.blockWindow = 0; this.cooldown = 0; }
    return true;
  }
  override limitDamage(d: number): number {
    if (this.phase === 1) return Math.min(d, Math.max(0, this.hp - Math.floor(this.maxHp * LORD.phase2At)));
    return d;
  }
  private enterPhase2(): void {
    this.phase = 2;
    this.transition = LORD.transitionTime;
    this.roared = false;
    this.invuln = LORD.transitionTime + 0.3;
    this.brokenT = this.hurtT = this.posture = 0;
    this.clearWarnings();
    this.attack = null;
    this.speed = 0;
    this.rig.playFor('roar', LORD.transitionTime);
    this.ctx.projectiles.clear();
    this.ctx.spells.show('doom', this.pos.x, this.pos.z, 0);
    this.ctx.events.emit('phase2', { enemy: this });
  }
  override update(dt: number): void {
    this.blockWindow = Math.max(0, this.blockWindow - dt);
    this.loco.guard = this.blockWindow > 0 && !this.attack;
    if (this.alive && this.phase === 1 && this.hp <= this.maxHp * LORD.phase2At + 0.5) this.enterPhase2();
    if (this.transition > 0 && this.alive) {
      this.transition -= dt;
      this.invuln = Math.max(this.invuln, 0.2);
      this.loco.speed = 0;
      const { vfx, player, cam, world } = this.ctx;
      vfx.aura(this.pos, RED, 3, 3.2, true);
      if (!this.roared && this.transition < LORD.transitionTime * 0.62) {
        this.roared = true;
        this.ctx.sound('roar');
        this.ctx.sound('thunder', undefined, 0.9);
        world.setBloodMoon(true);
        world.flash(1.6);
        cam.shake(1);
        vfx.ring(this.pos.x, this.pos.y, this.pos.z, 9, RED, 0.9);
        vfx.flashLight(this.pos.x, this.pos.y + 1.6, this.pos.z, RED, 160);
        const yaw = this.yawTo(player.pos);
        player.push.set(Math.sin(yaw) * 13, 0, Math.cos(yaw) * 13);
      }
      if (this.transition <= 0) {
        this.attacks = [...this.def.attacks, ...LORD_PHASE2];
        this.speedMul = LORD.speedMul;
        this.rig.stop(0.2);
        this.summonClones();
        this.cooldown = 1;
      }
      this.physics(dt);
      return;
    }
    super.update(dt);
    if (this.phase === 2 && this.alive) {
      this.ctx.vfx.aura(this.pos, RED, Math.random() < 0.4 ? 1 : 0, 0.6, false);
      this.cloneCd -= dt;
      if (this.cloneCd <= 0 && !this.attack && this.brokenT <= 0 && !this.ctx.enemies.some((e) => e.kind === 'bloodClone' && e.alive)) this.summonClones();
    }
  }
  private summonClones(): void {
    if (this.guided) return;
    this.cloneCd = LORD.cloneCooldown;
    this.ctx.events.emit('skill', { id: 'boss', name: 'Huyết Ảnh Phân Thân' });
    this.ctx.sound('summon', this.pos, 0.7);
    for (let i = 0; i < LORD.cloneCount; i++) {
      const a = this.yaw + (i === 0 ? 1.5 : -1.5), e = this.ctx.spawnEnemy('bloodClone', this.pos.x + Math.sin(a) * 3, this.pos.z + Math.cos(a) * 3);
      e.alert();
      this.ctx.vfx.ring(e.pos.x, e.pos.y, e.pos.z, 2, RED, 0.6);
      this.ctx.vfx.aura(e.pos, RED, 24, 1, true);
    }
  }
  protected override begin(def: AttackDef): void {
    super.begin(def);
    if (def.kind === 'danger') this.ctx.events.emit('skill', { id: 'boss', name: def.id === 'lord_leap' ? 'Huyết Hải Trầm Luân' : 'Nhất Kiếm Xuyên Tâm' });
    if (def.id === 'lord_rain') { this.ctx.events.emit('skill', { id: 'boss', name: 'Huyết Kiếm Vũ' }); this.ctx.sound('summon', this.pos, 0.6); }
  }
  protected override onAttackActive(def: AttackDef): void {
    if (def.id !== 'lord_rain') { super.onAttackActive(def); return; }
    const { player, vfx, swordDrops, collision, combat, cam } = this.ctx;
    const spec: StrikeSpec = { id: 'lord_rain', kind: 'danger', damage: LORD.rainDamage, posture: 0, knockback: 3, hitStop: 0.05, ranged: true };
    for (let i = 0; i < LORD.rainCount; i++) {
      const a = Math.random() * TAU, r = i % 3 === 0 ? 0.5 : 2.4 + Math.random() * 5, delay = LORD.rainDelay + i * 0.13;
      const p = new THREE.Vector3(player.pos.x + Math.cos(a) * r, 0, player.pos.z + Math.sin(a) * r);
      collision.resolve(p, 0.3);
      p.y = collision.heightAt(p.x, p.z);
      vfx.warnCircle(p.x, p.y, p.z, LORD.rainRadius, RED, delay + 0.24);
      swordDrops.drop(-1, new THREE.Vector3(p.x, p.y + 13, p.z), p, delay, 0.24, CRIMSON, (q) => {
        vfx.ring(q.x, q.y, q.z, LORD.rainRadius * 1.2, RED, 0.4);
        vfx.sparks(q, RED, 10, 6);
        this.ctx.sound('swordFall', q);
        cam.shake(0.18);
        if (this.alive) combat.blast(this, q.x, q.z, LORD.rainRadius, spec, LORD.rainDamage);
      });
    }
  }
  override onDeath(): void {
    super.onDeath();
    this.ctx.projectiles.clear();
    this.ctx.swordDrops.clear();
    for (const e of this.ctx.enemies) if (e.kind === 'bloodClone' && e.alive) { e.stoneReward = 0; e.hp = 0; e.alive = false; e.attack = null; e.onDeath(); }
  }
}
const ELEMENT_COLOR = Object.fromEntries(Object.entries(ELEMENT_INFO).map(([k, v]) => [k, new THREE.Color(v.color)])) as Record<keyof typeof ELEMENT_INFO, THREE.Color>;
const SMOKE = new THREE.Color(0.1, 0.12, 0.18), CRIMSON = new THREE.Color(1.5, 0.12, 0.06);

export function createEnemy(ctx: GameContext, kind: EnemyKind): Enemy {
  // Trong Bí Cảnh, tên, hệ, máu và công của địch theo luật riêng của nơi đó
  const id = ctx.cave?.meta.c, look = id && CAVES[id] ? { def: caveFoe(id, ENEMIES[kind]) } : undefined;
  return kind === 'bloodSwordLord' ? new BloodSwordLord(ctx, kind, look) : new Enemy(ctx, kind, look);
}
