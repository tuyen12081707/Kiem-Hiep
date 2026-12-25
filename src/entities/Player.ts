import * as THREE from 'three';
import { CANCEL, COMBAT, DASH, ELEMENTS, ELEMENT_INFO, MOVE, PLAYER, PLAYER_EXECUTE, REALMS, SKILLS, UPGRADES, UPGRADE_IDS, upgradeCost } from '../core/balance';
import { clamp01, damp, wrapAngle } from '../core/math';
import type { Element, SkillId, UpgradeId } from '../core/types';
import { canCancelAttack, nextParryWindow, pickMove, type GuardInput } from '../combat/formulas';
import type { Progress } from '../engine/SaveStore';
import { JADE } from '../fx/VfxSystem';
import type { GameContext } from '../game/context';
import { Actor } from './Actor';
import { defaultAvatar, type Avatar } from './Avatar';
import { CharacterRig } from './CharacterRig';
import { avatarStyle } from './rigStyles';

type State = 'free' | 'dodge' | 'cast' | 'drink' | 'meditate';

/** Người chơi: điều khiển, cảnh giới, tu luyện và phòng thủ. */
export class Player extends Actor {
  stones = 0;
  realm = 0;
  readonly upgrades: Record<UpgradeId, number> = { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 };
  readonly skills = new Set<SkillId>(['combo']);
  mp = 1; maxMp = 1; mpRegen = 1;
  skillPower = 1;
  attackSpeed = 1;
  mpOnHit: number = PLAYER.mpOnHit;
  potions: number = PLAYER.potions;
  guarding = false;
  state: State = 'free';
  private stateT = 0;
  private armor = false;
  private readonly velocity = new THREE.Vector2();
  private readonly wish = new THREE.Vector2();
  private airJumps = 0;
  private dodgeCd = 0;
  private dodgeYaw = 0;
  private dodgeMoved = 0;
  private sinceDodge = 9;
  private sincePress = 99;
  private parryWindow: number = COMBAT.parryWindow;
  private parryOk = false;
  private drank = false;
  private evadeCd = 0;
  private executeTarget: Actor | null = null;

  constructor(ctx: GameContext) {
    super(ctx, avatarStyle(defaultAvatar()), 'player', PLAYER.radius, PLAYER.height, JADE);
    this.setElement('moc');
    this.recompute(true);
  }

  // ───────────── Tu luyện ─────────────
  recompute(refill = false): void {
    const r = REALMS[this.realm].mul, u = this.upgrades, hpFrac = this.maxHp > 1 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round((PLAYER.hp + UPGRADES.thePhach.per * u.thePhach) * r);
    this.maxMp = Math.round((PLAYER.mp + UPGRADES.noiLuc.per * u.noiLuc) * (1 + (r - 1) * 0.6));
    this.maxPosture = PLAYER.posture + 8 * u.thePhach;
    this.attackPower = PLAYER.attack * (1 + UPGRADES.congLuc.per * u.congLuc) * r;
    this.skillPower = 1 + 0.08 * u.noiLuc;
    this.mpRegen = PLAYER.mpRegen * (1 + UPGRADES.hoiKhi.per * u.hoiKhi) * r;
    this.postureRegen = PLAYER.postureRegen * (1 + UPGRADES.hoiKhi.per * u.hoiKhi);
    this.attackSpeed = 1 + this.realm * 0.05;
    if (refill) { this.hp = this.maxHp; this.mp = this.maxMp; }
    else { this.hp = Math.min(this.maxHp, Math.max(1, Math.round(this.maxHp * hpFrac))); this.mp = Math.min(this.mp, this.maxMp); }
  }
  get totalUpgrades(): number { return UPGRADE_IDS.reduce((s, id) => s + this.upgrades[id], 0); }
  buyUpgrade(id: UpgradeId): boolean {
    const lv = this.upgrades[id], cost = upgradeCost(id, lv);
    if (lv >= UPGRADES[id].max || this.stones < cost) return false;
    this.stones -= cost;
    this.upgrades[id]++;
    this.recompute();
    return true;
  }
  canBreakthrough(): boolean { const n = REALMS[this.realm + 1]; return !!n && this.stones >= n.cost && this.totalUpgrades >= n.upgrades; }
  breakthrough(): boolean {
    if (!this.canBreakthrough()) return false;
    this.stones -= REALMS[++this.realm].cost;
    this.recompute(true);
    return true;
  }
  canLearn(id: SkillId): boolean { return !this.skills.has(id) && this.stones >= SKILLS[id].cost && this.realm >= SKILLS[id].realm; }
  learn(id: SkillId): boolean {
    if (!this.canLearn(id)) return false;
    this.stones -= SKILLS[id].cost;
    this.skills.add(id);
    return true;
  }
  /** Đổi diện mạo. faceOnly chỉ nắn lưới mặt nên kéo thanh trượt vẫn mượt. */
  setAvatar(a: Avatar, faceOnly = false): void {
    if (faceOnly) { this.rig.applyFace(a.face); return; }
    const old = this.rig, next = new CharacterRig(avatarStyle(a));
    next.setVisible(old.root.visible);
    this.replaceRig(next);
    this.setElement(this.element);
  }
  loadFrom(p: Progress): void {
    this.setAvatar(p.avatar);
    this.stones = p.stones;
    this.realm = p.realm;
    Object.assign(this.upgrades, p.upgrades);
    this.skills.clear();
    for (const s of p.skills) this.skills.add(s);
    this.revive();
  }
  revive(): void {
    this.alive = true;
    this.state = 'free';
    this.attack = null;
    this.brokenT = this.hurtT = this.invuln = this.posture = 0;
    this.potions = PLAYER.potions;
    this.velocity.set(0, 0);
    this.rig.stop(0.01);
    this.rig.dissolve.value = 0;
    this.trail.clear();
    this.recompute(true);
  }
  setElement(e: Element): void {
    this.element = e;
    this.rig.bladeMaterial.emissive.set(ELEMENT_INFO[e].color);
  }
  gainMp(v: number): void { this.mp = Math.min(this.maxMp, this.mp + v); }

  // ───────────── Phòng thủ ─────────────
  guardInfo(from: THREE.Vector3): Omit<GuardInput, 'kind'> {
    const canGuard = this.brokenT <= 0 && this.hurtT <= 0 && (this.state === 'free' || this.state === 'meditate') && (!this.attack || this.attack.phase !== 'active') && this.attack?.def.id !== 'execute';
    return { invulnerable: this.invuln > 0 || this.attack?.def.id === 'execute', guarding: this.guarding, sincePress: this.sincePress, parryWindow: this.parryWindow, angle: wrapAngle(this.yawTo(from) - this.yaw), canGuard };
  }
  onParry(src: Actor): void {
    this.parryOk = true;
    this.sincePress = 99;
    this.posture = Math.max(0, this.posture - 14);
    this.gainMp(COMBAT.parryMpGain);
    this.invuln = Math.max(this.invuln, 0.12);
    this.yaw = this.yawTo(src.pos);
    this.rig.playFor('parry', 0.3);
  }
  /** Né sát nút: thưởng một nhịp chậm và chút nội lực. */
  onEvade(src: Actor): void {
    if (this.evadeCd > 0 || (this.state !== 'dodge' && !this.ctx.skills.dashing && !this.ctx.skills.moves.busy)) return;
    this.evadeCd = 0.6;
    this.gainMp(5);
    this.ctx.engine.slowMotion(0.22, 0.4);
    this.ctx.vfx.ghost(this.rig, JADE, 0.45);
    this.ctx.events.emit('damage', { pos: this.center(), amount: 0, multiplier: 1, toPlayer: true, outcome: 'evade', critical: src.team === 'enemy' });
  }
  onBroken(): void {
    this.posture = 0;
    this.brokenT = COMBAT.playerBrokenTime;
    this.interrupt();
    this.rig.playFor('broken', COMBAT.playerBrokenTime);
    this.ctx.events.emit('notice', { text: 'Thế thủ đã vỡ!', tone: 'warn' });
  }
  onHurt(_from: THREE.Vector3, _damage: number, heavy: boolean): void {
    this.invuln = Math.max(this.invuln, COMBAT.hurtInvuln);
    this.ctx.sound('hurt');
    if (this.armor && !heavy) return;
    this.interrupt();
    this.hurtT = COMBAT.hurtTime * (heavy ? 1.35 : 1);
    this.rig.playFor('hurt', this.hurtT + 0.1);
  }
  private interrupt(): void {
    this.attack = null;
    this.state = 'free';
    this.armor = false;
    this.guarding = false;
    this.executeTarget = null;
    this.gravityScale = 1;
    this.ctx.skills.interrupt();
  }
  onDeath(): void {
    this.interrupt();
    this.rig.playFor('death', 1.6, true);
    this.ctx.sound('death');
    this.ctx.engine.slowMotion(1.2, 0.35);
    this.ctx.events.emit('playerDied', null);
  }

  // ───────────── Hành động ─────────────
  beginCast(time: number, armor = false): void {
    this.cancelAttack();
    this.state = 'cast';
    this.stateT = time;
    this.armor = armor;
    this.guarding = false;
  }
  setMeditate(on: boolean): void {
    if (on) { this.cancelAttack(); this.state = 'meditate'; this.velocity.set(0, 0); this.rig.playFor('meditate', 1.4, true, 0.3); }
    else if (this.state === 'meditate') { this.state = 'free'; this.rig.stop(0.35); }
  }
  /** Tự xoay về mục tiêu hợp lý gần nhất khi ra đòn. */
  aimAssist(range: number, toward?: number, cone = 0.95): void {
    const lock = this.ctx.lockTarget;
    if (lock?.alive) { this.yaw = this.yawTo(lock.pos); return; }
    const want = toward ?? (this.wish.lengthSq() > 0.01 ? Math.atan2(this.wish.x, this.wish.y) : this.yaw);
    let best: Actor | null = null, score = Infinity;
    for (const e of this.ctx.enemies) {
      if (!e.alive || e.stealth > 0.5) continue;
      const d = this.distTo(e.pos), a = Math.abs(wrapAngle(this.yawTo(e.pos) - want));
      if (d > range + e.radius || a > (d < 2.4 ? Math.max(1.7, cone) : cone)) continue;
      const s = d + a * 2.5;
      if (s < score) { score = s; best = e; }
    }
    this.yaw = best ? this.yawTo(best.pos) : want;
  }
  protected override limitLunge(d: number): number {
    for (const e of this.ctx.enemies) {
      if (!e.alive) continue;
      const dist = this.distTo(e.pos), gap = this.radius + e.radius + 0.35;
      if (dist < gap + d && Math.abs(wrapAngle(this.yawTo(e.pos) - this.yaw)) < 0.8) return Math.max(0, dist - gap);
    }
    return d;
  }
  private findExecutable(): Actor | null {
    let best: Actor | null = null, bd: number = COMBAT.executeRange;
    for (const e of this.ctx.enemies) {
      if (!e.alive || e.brokenT <= 0.15) continue;
      const d = this.distTo(e.pos) - e.radius;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  update(dt: number): void {
    const { input, cam, skills } = this.ctx;
    this.invuln = Math.max(0, this.invuln - dt);
    this.evadeCd = Math.max(0, this.evadeCd - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.sincePress += dt;
    this.sinceDodge += dt;
    if (!this.alive) { this.loco.speed = 0; this.guarding = false; this.gravityScale = 1; this.physics(dt); return; }
    if (this.brokenT > 0) this.brokenT = Math.max(0, this.brokenT - dt);
    this.tickPosture(this.guarding ? dt * 0.6 : dt);
    this.gainMp(this.mpRegen * dt);

    const { f, r } = input.direction();
    const sn = Math.sin(cam.yaw), cs = Math.cos(cam.yaw);
    this.wish.set(sn * f - cs * r, cs * f + sn * r);
    if (this.wish.lengthSq() > 1) this.wish.normalize();
    const moving = this.wish.lengthSq() > 0.01, wishYaw = moving ? Math.atan2(this.wish.x, this.wish.y) : this.yaw;

    ELEMENTS.forEach((e, i) => {
      if (input.consume(`el${i + 1}` as 'el1')) { this.setElement(e); this.ctx.sound('ui'); this.ctx.vfx.aura(this.pos, new THREE.Color(ELEMENT_INFO[e].color), 16, 0.7, true); }
    });

    const stunned = this.hurtT > 0 || this.brokenT > 0;
    if (this.state !== 'free' && this.state !== 'meditate') {
      this.stateT -= dt;
      if (this.stateT <= 0) { this.state = 'free'; this.armor = false; }
    }
    const executing = this.attack?.def.id === 'execute';
    const canCancel = !stunned && !executing && (this.state !== 'cast' || skills.cancelable) && this.state !== 'meditate' && !skills.dashing;
    // Cắt được động tác thừa: pha chuẩn bị, pha thu chiêu, hoặc ngay khi nhát chém đã trúng
    const open = canCancel && canCancelAttack(this.attack?.phase ?? null, (this.attack?.hit.size ?? 0) > 0);
    const airborne = !this.grounded && this.pos.y - this.ctx.collision.heightAt(this.pos.x, this.pos.z) > MOVE.plunge.minHeight;
    const dodgeOpen = this.state !== 'dodge' || this.stateT < PLAYER.dodge.time * 0.55;
    const move = (key: 'wave' | 'dash' | 'attack'): boolean => {
      const d = input.directionAt(key), id = pickMove({ key, forward: d.f, side: d.r, airborne, dodging: this.sinceDodge < 0.22 || this.state === 'dodge', comboHits: skills.comboHits });
      if (!id || !skills.moves.ready(id)) return false;
      this.endAction();
      if (id === 'comboWave') skills.spendCombo(); else skills.clearQueue();
      return skills.moves.start(id, yawOf(d));
    };

    const yawOf = (d: { f: number; r: number }): number => (d.f || d.r ? Math.atan2(sn * d.f - cs * d.r, cs * d.f + sn * d.r) : moving ? wishYaw : this.yaw);

    // Thứ tự ưu tiên: đỡ > né > nhảy > tuyệt kỹ > đánh thường > uống
    if (input.peek('guard') && open && this.state !== 'dodge') {
      input.consume('guard');
      this.parryWindow = nextParryWindow(this.parryWindow, this.sincePress, this.parryOk);
      this.parryOk = false;
      this.sincePress = 0;
      this.endAction();
      skills.clearQueue();
      const lock = this.ctx.lockTarget;
      if (lock) this.yaw = this.yawTo(lock.pos); else this.faceNearestThreat();
    }
    this.guarding = input.isHeld('guard') && canCancel && this.state === 'free' && !this.attack;

    if (open && this.state !== 'dodge' && this.dodgeCd <= 0 && input.consume('dodge')) { this.endAction(); const d = input.directionAt('dodge'); this.startDodge(d.f || d.r || moving ? yawOf(d) : this.yaw + Math.PI); }
    if (open && dodgeOpen && input.peek('jump') && (this.grounded || this.airJumps > 0)) {
      input.consume('jump');
      this.endAction();
      skills.clearQueue();
      this.jump(moving);
    }
    if (canCancel && input.peek('dash')) {
      input.consume('dash');
      if (!move('dash') && skills.startDash(yawOf(input.directionAt('dash')))) { this.state = 'cast'; this.stateT = DASH.time; this.guarding = false; }
    }
    if (open && dodgeOpen) {
      if (input.consume('swords')) skills.swords();
      else if (input.consume('wave')) { if (!move('wave')) skills.wave(); }
      else if (input.consume('attack')) {
        const t = this.attack ? null : this.findExecutable();
        if (t) { this.endAction(); this.startExecute(t); }
        else if (!move('attack')) { if (this.state !== 'free') this.endAction(); skills.combo(); }
      }
      if (input.consume('potion') && this.state === 'free' && !this.attack && this.grounded) this.startDrink();
    } else if (canCancel && this.attack?.phase === 'active' && this.attack.def.id.startsWith('combo') && input.consume('attack')) skills.combo();

    // Đòn đánh
    if (this.attack) {
      if (executing && this.executeTarget?.alive) this.yaw = this.yawTo(this.executeTarget.pos);
      const id = this.attack.def.id;
      skills.moves.onPhase(id, this.tickAttack(dt));
      skills.tryChain();
      // Đang giữ phím chạy thì bỏ phần thu chiêu, bước đi luôn
      const a = this.attack as typeof this.attack | null;
      if (a && moving && !executing && !skills.chaining && a.phase === 'recovery' && a.t > a.windup + a.active + a.recovery * CANCEL.moveAfter) { this.cancelAttack(); this.velocity.set(this.wish.x, this.wish.y).multiplyScalar(PLAYER.run * 0.6); }
    }
    const plunging = this.attack?.def.id === 'airStrike';
    this.gravityScale = plunging ? (this.attack?.phase === 'active' ? MOVE.plunge.gravity : 1) : this.attack && !this.grounded && this.vy < 1 ? 0.22 : 1;

    if (this.state === 'dodge') this.tickDodge();
    if (this.state === 'drink' && !this.drank && this.stateT < PLAYER.potionTime * 0.45) {
      this.drank = true;
      this.potions--;
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * PLAYER.potionHeal));
      this.ctx.vfx.aura(this.pos, HEAL, 34, 0.7, false);
    }
    this.moveLocomotion(dt, moving, wishYaw, stunned);
    this.physics(dt);
    if (this.grounded) this.airJumps = PLAYER.airJumps;
  }

  private moveLocomotion(dt: number, moving: boolean, wishYaw: number, stunned: boolean): void {
    const { input, lockTarget } = this.ctx;
    const free = !stunned && !this.attack && (this.state === 'free' || this.state === 'drink') && !this.ctx.skills.dashing;
    const sprint = input.isHeld('sprint') && moving && !this.guarding && this.state === 'free';
    const drift = !stunned && this.attack !== null && this.attack.def.id.startsWith('combo');
    const max = drift ? PLAYER.run * CANCEL.attackDrift : !free ? 0 : this.guarding || this.state === 'drink' ? PLAYER.walk : sprint ? PLAYER.sprint : PLAYER.run;
    const k = this.grounded ? PLAYER.accel : PLAYER.airAccel;
    this.velocity.x = damp(this.velocity.x, this.wish.x * max, k, dt);
    this.velocity.y = damp(this.velocity.y, this.wish.y * max, k, dt);
    const speed = this.velocity.length();
    if (speed > 0.02) this.moveBy(this.velocity.x * dt, this.velocity.y * dt);
    if (free) {
      if (lockTarget?.alive && !sprint) this.turnTo(this.yawTo(lockTarget.pos), PLAYER.turn, dt);
      else if (moving) this.turnTo(wishYaw, PLAYER.turn, dt);
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), n = speed || 1;
    this.loco.speed = speed;
    this.loco.dirX = (this.velocity.x * c - this.velocity.y * s) / n;
    this.loco.dirZ = (this.velocity.x * s + this.velocity.y * c) / n;
    this.loco.grounded = this.grounded;
    this.loco.vy = this.vy;
    this.loco.guard = this.guarding;
    this.loco.combat = this.ctx.enemies.some((e) => e.alive && e.alerted);
  }
  private faceNearestThreat(): void {
    let best: Actor | null = null, d = 6;
    for (const e of this.ctx.enemies) { const k = this.distTo(e.pos); if (e.alive && k < d) { d = k; best = e; } }
    if (best) this.yaw = this.yawTo(best.pos);
  }
  /** Kết thúc ngay việc đang làm (đòn đánh, thu chiêu, uống, né) để nhường cho thao tác mới. */
  private endAction(): void {
    if (this.attack || this.state !== 'free') { this.cancelAttack(); this.rig.setGlow(0); }
    this.state = 'free';
    this.armor = false;
  }
  private jump(moving: boolean): void {
    // Giữ đà chạy khi bật lên giữa đòn đánh
    if (moving) this.velocity.set(this.wish.x, this.wish.y).multiplyScalar(Math.max(this.velocity.length(), PLAYER.run * 0.95));
    if (!this.grounded) { this.airJumps--; this.ctx.vfx.ring(this.pos.x, this.pos.y - 0.1, this.pos.z, 1.1, JADE, 0.35); }
    else this.ctx.vfx.dust(this.pos.x, this.pos.y, this.pos.z, 6, 1, DUST2, 0.25);
    this.vy = PLAYER.jump;
    this.grounded = false;
    this.ctx.sound('jump');
  }
  private startDodge(yaw: number): void {
    this.cancelAttack();
    this.ctx.skills.clearQueue();
    this.state = 'dodge';
    this.stateT = PLAYER.dodge.time;
    this.dodgeYaw = yaw;
    this.dodgeMoved = 0;
    this.sinceDodge = 0;
    this.dodgeCd = PLAYER.dodge.time + PLAYER.dodge.cooldown;
    this.invuln = Math.max(this.invuln, PLAYER.dodge.iframes);
    if (!this.ctx.lockTarget && Math.abs(wrapAngle(yaw - this.yaw)) < 2.4) this.yaw = yaw;
    this.rig.playFor('dodge', PLAYER.dodge.time);
    this.ctx.sound('dodge');
    this.ctx.vfx.dust(this.pos.x, this.pos.y, this.pos.z, 7, 1.3, DUST2, 0.28);
  }
  private tickDodge(): void {
    this.sinceDodge = 0;
    const k = clamp01(1 - this.stateT / PLAYER.dodge.time), want = PLAYER.dodge.distance * (1 - (1 - k) ** 2.2), d = want - this.dodgeMoved;
    this.dodgeMoved = want;
    this.moveBy(Math.sin(this.dodgeYaw) * d, Math.cos(this.dodgeYaw) * d);
  }
  private startDrink(): void {
    if (this.potions <= 0) { this.ctx.events.emit('notice', { text: 'Hồ lô linh tửu đã cạn', tone: 'warn' }); this.ctx.sound('deny'); return; }
    if (this.hp >= this.maxHp) return;
    this.state = 'drink';
    this.stateT = PLAYER.potionTime;
    this.drank = false;
    this.rig.playFor('drink', PLAYER.potionTime);
    this.ctx.sound('drink');
  }
  private startExecute(t: Actor): void {
    this.executeTarget = t;
    this.yaw = this.yawTo(t.pos);
    const d = Math.max(0, this.distTo(t.pos) - t.radius - this.radius - 0.55);
    this.moveBy(Math.sin(this.yaw) * d, Math.cos(this.yaw) * d);
    this.ctx.vfx.ghost(this.rig, JADE, 0.45);
    this.startAttack(PLAYER_EXECUTE);
    this.ctx.sound('slashHeavy');
    this.ctx.events.emit('skill', { id: 'execute', name: 'Phá Thế', element: this.element });
  }
}
const HEAL = new THREE.Color(0.35, 1, 0.5), DUST2 = new THREE.Color(0.38, 0.35, 0.29);
