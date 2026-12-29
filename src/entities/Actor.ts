import * as THREE from 'three';
import { COMBAT } from '../core/balance';
import { clamp01, dampAngle, lerpAngle } from '../core/math';
import type { AttackDef, Element, Team } from '../core/types';
import type { GuardInput } from '../combat/formulas';
import { postureRegenRate } from '../combat/formulas';
import { SlashTrail } from '../fx/VfxSystem';
import type { GameContext } from '../game/context';
import { ensureModel, hasModel } from './CharacterModels';
import { CharacterRig, type Locomotion, type RigStyle } from './CharacterRig';

export interface BladeSample { b0: THREE.Vector3; t0: THREE.Vector3; b1: THREE.Vector3; t1: THREE.Vector3 }
export interface ActiveAttack {
  def: AttackDef;
  t: number;
  windup: number; active: number; recovery: number;
  phase: 'windup' | 'active' | 'recovery';
  hit: Set<Actor>;
  fired: boolean;
  lunged: number;
  /** Quãng đã lướt thêm để bám người thật đang chạy (Player.cling). */ clung?: number;
  hands: ('R' | 'L')[];
}
const GRAVITY = 20;

/** Phần chung của người chơi và kẻ địch: vật lý, đòn đánh theo pha, thế, rig và vệt kiếm. */
export abstract class Actor {
  readonly pos = new THREE.Vector3();
  readonly prev = new THREE.Vector3();
  readonly renderPos = new THREE.Vector3();
  /** Xung lực đẩy lùi, tắt dần. */
  readonly push = new THREE.Vector3();
  rig: CharacterRig;
  readonly trail: SlashTrail;
  readonly blades: Record<'R' | 'L', BladeSample> = {
    R: { b0: new THREE.Vector3(), t0: new THREE.Vector3(), b1: new THREE.Vector3(), t1: new THREE.Vector3() },
    L: { b0: new THREE.Vector3(), t0: new THREE.Vector3(), b1: new THREE.Vector3(), t1: new THREE.Vector3() },
  };
  readonly loco: Locomotion = { speed: 0, dirX: 0, dirZ: 1, grounded: true, vy: 0, guard: false, combat: false };
  yaw = 0;
  prevYaw = 0;
  vy = 0;
  grounded = true;
  alive = true;
  /** Người chơi ở máy khác: mọi phán quyết về họ do máy đó làm. */
  readonly remote: boolean = false;
  hp = 1; maxHp = 1;
  posture = 0; maxPosture = 1; postureRegen = 10; postureDelay = 0;
  brokenT = 0;
  hurtT = 0;
  invuln = 0;
  attack: ActiveAttack | null = null;
  attackPower = 10;
  element: Element = 'kim';
  gravityScale = 1;

  constructor(protected readonly ctx: GameContext, style: RigStyle, readonly team: Team, readonly radius: number, readonly height: number, trailColor: THREE.Color) {
    this.rig = new CharacterRig(style);
    this.trail = new SlashTrail(trailColor);
    this.mountRig();
    ctx.engine.scene.add(this.trail.mesh);
    // Mẫu chưa nạp: đang mặc tạm mẫu có sẵn, về tới nơi thì thay
    if (!hasModel(style.model)) void ensureModel(style.model).then((ok) => {
      const old = this.rig;
      if (!ok || this.scrapped || old.style !== style) return;
      const next = new CharacterRig(style);
      next.setVisible(old.root.visible); next.dissolve.value = old.dissolve.value; next.lift = old.lift;
      if (old.bare) next.unarm();
      this.replaceRig(next);
    });
  }
  private scrapped = false;
  /** Thay ngoại hình tại chỗ. Dựng rig mới trước khi hủy rig cũ để shader không phải compile lại. */
  protected replaceRig(next: CharacterRig): void {
    const old = this.rig;
    this.rig = next;
    this.mountRig();
    this.ctx.vfx.releaseGhosts();
    old.dispose();
    this.syncRig();
    for (const c of next.cloths) c.reset();
  }
  private mountRig(): void {
    this.rig.addTo(this.ctx.engine.scene);
    this.rig.onFootstep = (side, speed) => {
      this.ctx.sound('step', this.pos, this.team === 'player' ? 0.7 : 0.4, side > 0 ? 1 : 0);
      if (speed > 3.4) {
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        this.ctx.vfx.dust(this.pos.x + c * side * 0.1 - s * 0.1, this.pos.y, this.pos.z - s * side * 0.1 - c * 0.1, speed > 7 ? 4 : 2, 0.5, DUST, 0.2);
      }
    };
  }

  place(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.ctx.collision.heightAt(x, z), z);
    this.ctx.collision.resolve(this.pos, this.radius);
    this.pos.y = this.ctx.collision.heightAt(this.pos.x, this.pos.z);
    this.prev.copy(this.pos);
    this.yaw = this.prevYaw = yaw;
    this.push.set(0, 0, 0);
    this.vy = 0;
    this.syncRig();
    for (const c of this.rig.cloths) c.reset();
  }
  savePrev(): void { this.prev.copy(this.pos); this.prevYaw = this.yaw; }

  /** Mọi dịch chuyển ngang đều đi qua CollisionWorld nên không thể xuyên tường hay rơi khỏi bản đồ. */
  /** Mọi dịch chuyển ngang (chạy, lướt, đẩy lùi, tách nhau) đều qua đây: không xuyên vật cản và không lún xuống dốc. */
  moveBy(dx: number, dz: number): boolean {
    const hit = this.ctx.collision.move(this.pos, dx, dz, this.radius);
    this.pos.y = Math.max(this.pos.y, this.ctx.collision.heightAt(this.pos.x, this.pos.z));
    return hit;
  }
  protected physics(dt: number): void {
    if (this.push.x || this.push.z) {
      this.moveBy(this.push.x * dt, this.push.z * dt);
      this.push.multiplyScalar(Math.exp(-7 * dt));
      if (this.push.lengthSq() < 0.01) this.push.set(0, 0, 0);
    }
    const ground = this.ctx.collision.heightAt(this.pos.x, this.pos.z);
    const wasGrounded = this.grounded, fallSpeed = -this.vy;
    this.vy -= GRAVITY * this.gravityScale * dt;
    this.pos.y += this.vy * dt;
    // Bám dốc và bậc thang khi đi xuống, không nảy
    const stick = wasGrounded && this.vy <= 0 ? 0.35 : 0;
    if (this.pos.y <= ground + stick) {
      this.pos.y = ground;
      this.vy = 0;
      this.grounded = true;
      if (!wasGrounded && fallSpeed > 4) this.onLand(fallSpeed);
    } else this.grounded = false;
  }
  protected onLand(speed: number): void {
    this.ctx.sound('land', this.pos, Math.min(1, speed / 11));
    this.ctx.vfx.dust(this.pos.x, this.pos.y, this.pos.z, 8, 1.3, DUST, 0.3);
  }

  startAttack(def: AttackDef, speed = 1): void {
    this.attack = {
      def, t: 0, windup: def.windup / speed, active: def.active / speed, recovery: def.recovery / speed, phase: 'windup', hit: new Set(), fired: false, lunged: 0,
      hands: def.clip === 'palmLeft' ? ['L'] : def.clip === 'doubleStab' || def.clip === 'slam' || def.clip === 'leapSlam' ? ['R', 'L'] : ['R'],
    };
    this.rig.play(def.clip, this.attack.windup, this.attack.active, this.attack.recovery);
  }
  cancelAttack(): void { this.attack = null; this.rig.stop(0.1); }

  /** Tiến đòn đánh một tick. Trả về pha vừa bước vào, hoặc 'end' khi xong. */
  protected tickAttack(dt: number): 'windup' | 'active' | 'recovery' | 'end' | null {
    const a = this.attack;
    if (!a) return null;
    const before = a.phase;
    a.t += dt;
    a.phase = a.t < a.windup ? 'windup' : a.t < a.windup + a.active ? 'active' : 'recovery';
    if (a.def.lunge > 0) {
      const s = a.windup * (a.def.clip === 'leapSlam' ? 0.42 : 0.72), e = a.windup + a.active * (a.def.clip === 'leapSlam' ? 0.2 : 0.9);
      const k = clamp01((a.t - s) / (e - s)), want = a.def.lunge * k * k * (3 - 2 * k), d = this.limitLunge(want - a.lunged);
      if (d > 0) this.moveBy(Math.sin(this.yaw) * d, Math.cos(this.yaw) * d);
      a.lunged = want;
    }
    if (a.t >= a.windup + a.active + a.recovery) { this.attack = null; return 'end'; }
    return a.phase !== before ? a.phase : null;
  }
  /** Lao tới nhưng dừng trước mặt mục tiêu thay vì đẩy xuyên qua. */
  protected limitLunge(d: number): number { return d; }

  protected tickPosture(dt: number): void {
    this.postureDelay = Math.max(0, this.postureDelay - dt);
    if (this.postureDelay === 0 && this.brokenT <= 0) this.posture = Math.max(0, this.posture - postureRegenRate(this.postureRegen, this.hp / this.maxHp) * dt);
  }
  addPosture(v: number): boolean {
    if (this.brokenT > 0 || !this.alive) return false;
    this.posture = Math.min(this.maxPosture, this.posture + v);
    this.postureDelay = COMBAT.postureDelay;
    return this.posture >= this.maxPosture;
  }
  turnTo(yaw: number, rate: number, dt: number): void { this.yaw = dampAngle(this.yaw, yaw, rate, dt); }
  yawTo(p: THREE.Vector3): number { return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  distTo(p: THREE.Vector3): number { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  center(out = new THREE.Vector3()): THREE.Vector3 { return out.set(this.pos.x, this.pos.y + this.height * 0.58 + this.liftY, this.pos.z); }
  /** Độ cao clip nhảy nâng thân lên, để hurtbox và chỉ báo bám đúng hình. */
  get liftY(): number { return this.rig.joints.body.position.y * this.rig.style.scale; }

  abstract guardInfo(from: THREE.Vector3): Omit<GuardInput, 'kind'>;
  abstract onBroken(): void;
  abstract onHurt(from: THREE.Vector3, damage: number, heavy: boolean): void;
  abstract onDeath(): void;
  /** Chặn sát thương vượt mốc (ví dụ mốc chuyển giai đoạn của Boss). */
  limitDamage(d: number, _src: Actor | null = null): number { return d; }

  private syncRig(): void {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.rig.updateMatrices();
  }
  /** Tạo dáng rig trong fixed step rồi lấy mẫu lưỡi kiếm, nên hitbox khớp hoạt họa từng tick. */
  poseRig(dt: number): void {
    this.rig.update(dt, this.loco);
    this.syncRig();
    for (const h of ['R', 'L'] as const) {
      const s = this.blades[h];
      s.b0.copy(s.b1); s.t0.copy(s.t1);
      this.rig.getBlade(h, s.b1, s.t1);
    }
    const a = this.attack;
    if (a && !a.def.projectile && (a.phase === 'active' || (a.phase === 'windup' && a.t > a.windup * 0.86))) {
      const h = a.hands.length === 2 ? (a.t < a.windup + a.active * 0.5 ? 'R' : 'L') : a.hands[0];
      this.trail.push(this.blades[h].b1, this.blades[h].t1);
    }
    this.rig.updateCloth(dt, this.pos.y + this.liftY);
  }
  /** Nội suy vị trí giữa hai tick để hình mượt ở mọi tần số quét. */
  interpolate(alpha: number, dt: number): void {
    this.renderPos.lerpVectors(this.prev, this.pos, alpha);
    this.rig.root.position.copy(this.renderPos);
    this.rig.root.rotation.y = lerpAngle(this.prevYaw, this.yaw, alpha);
    if (dt > 0) this.rig.interpolatePose(alpha, dt, this.grounded ? this.ctx.collision.heightAt : null);
    this.rig.offsetCloth(this.renderPos.x - this.pos.x, this.renderPos.y - this.pos.y, this.renderPos.z - this.pos.z);
    this.trail.update(dt);
  }
  dispose(): void {
    this.scrapped = true;
    this.ctx.vfx.releaseGhosts();
    this.rig.dispose();
    this.trail.dispose();
  }
}
export const DUST = new THREE.Color(0.32, 0.28, 0.22);
