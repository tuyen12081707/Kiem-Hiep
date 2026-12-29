import * as THREE from 'three';
import { ARMS_COMBO, ARMS_STRIKES, ELEMENTS, MOVE_ATTACKS, PLAYER, PLAYER_EXECUTE } from '../core/balance';
import { lerp, lerpAngle } from '../core/math';
import type { AttackDef, ClipName, EnemyDef } from '../core/types';
import type { GameContext } from '../game/context';
import { FLAG, PK, type NetEvent, type NetState } from '../net/wire';
import type { Avatar } from './Avatar';
import { CharacterRig, type RigStyle } from './CharacterRig';
import { CLIPS } from './clips';
import { Enemy } from './EnemyFactory';
import { avatarStyle } from './rigStyles';
import { ensureModel } from './CharacterModels';

const DEF: EnemyDef = { kind: 'bandit', name: '', element: 'kim', hp: 1, posture: 1, postureRegen: 0, attack: 0, walk: 0, run: 0, radius: PLAYER.radius, height: PLAYER.height, scale: 1, aggro: 0, preferred: 0, flinch: 0, stones: 0, boss: false, attacks: [] };
export const ATTACKS: Record<string, AttackDef> = Object.fromEntries([...Object.values(ARMS_COMBO).flat(), ...Object.values(MOVE_ATTACKS), ...Object.values(ARMS_STRIKES).flatMap((s) => Object.values(s)), PLAYER_EXECUTE].map((d) => [d.id, d]));
const TRAIL = new THREE.Color(0.75, 0.85, 1);

/** Người chơi khác trong võ đài. Chỉ dựng lại những gì máy kia gửi, không tự nghĩ và không tự gây sát thương. */
export class RemoteFoe extends Enemy {
  override readonly remote = true;
  private readonly buffer: NetState[] = [];
  /** Việc chờ diễn, tách khỏi mẫu vị trí để gói tới dồn cục cũng không mất động tác. */
  private queue: NetEvent[] = [];
  private offset = Infinity;
  private seen = -1;
  private heard = performance.now();
  private placed = false;
  kills = 0; deaths = 0; flags = 0;
  /** Số thứ tự nhân vật, và số mạng lúc trận bắt đầu (dành cho bản cũ không biết trận mới là gì). */
  hero = 0; base = { kills: 0, deaths: 0 };
  /** Đã vào hẳn trong sân và còn lên tiếng: đã nhận ít nhất một gói, và gói cuối chưa quá cũ. */
  get here(): boolean { return this.buffer.length > 0 && performance.now() - this.heard < PK.away; }
  constructor(ctx: GameContext, readonly slot: string, readonly name: string, look: Avatar | RigStyle, private readonly onEvent: (foe: RemoteFoe, e: NetEvent) => void, private readonly pace: { delay: number; stale: number } = PK) {
    super(ctx, 'bandit', { def: { ...DEF, name }, style: 'model' in look ? look : avatarStyle(look), trail: TRAIL });
    this.rig.setVisible(false);
    this.alive = false;
    if ('hero' in look) this.hero = look.hero;
  }
  private dressing = 0;
  /** Người ta đổi nhân vật: tải mẫu xong mới thay thân tại chỗ, trong lúc chờ vẫn thấy hình cũ. */
  wear(look: Avatar): void {
    const style = avatarStyle(look), turn = ++this.dressing;
    this.hero = look.hero;
    void ensureModel(style.model).then(() => {
      if (turn !== this.dressing || this.gone) return;
      const old = this.rig, next = new CharacterRig(style);
      next.setVisible(old.root.visible); next.dissolve.value = old.dissolve.value; next.lift = old.lift;
      this.replaceRig(next);
    });
  }
  /** Đồng hồ của máy kia tại khung hình đang dựng. */
  private get playhead(): number { return performance.now() - this.offset - this.pace.delay; }
  /** Đã tới lúc diễn việc xảy ra ở thời điểm t bên máy kia chưa. */
  due(t: number): boolean { return t <= this.playhead; }
  hear(s: NetState): void {
    const now = performance.now(), last = this.buffer[this.buffer.length - 1];
    this.heard = now;
    // Lùi hẳn về trước nghĩa là trạng thái cũ của người ngồi trước để lại: bắt đầu lại
    if (last && s.t < last.t - 3000) { this.buffer.length = 0; this.offset = Infinity; this.seen = -1; this.queue.length = 0; }
    else if (last && s.t <= last.t) return;
    // Lấy gói tới nhanh nhất làm mốc giờ, nới dần để theo được khi đường truyền đổi
    this.offset = Math.min(this.offset + 1, now - s.t);
    this.buffer.push(s);
    for (const e of s.events) if (e[0] > this.seen && this.queue.length < 200) { this.seen = e[0]; this.queue.push(e); }
    if (this.buffer.length > 30) this.buffer.shift();
  }

  override update(dt: number): void {
    const b = this.buffer, now = this.playhead;
    if (!b.length) return;
    while (b.length > 2 && b[1].t <= now) b.shift();
    const a = b[0], c = b[1] ?? a, k = c.t > a.t ? Math.max(0, Math.min(1.25, (now - a.t) / (c.t - a.t))) : 0, s = k > 0.5 ? c : a;
    // Đoán thêm chỉ theo phương ngang: đoán cả độ cao thì lúc rơi xuống hình chui qua mặt đất
    const spot = this.spot.set(lerp(a.x, c.x, k), lerp(a.y, c.y, Math.min(1, k)), lerp(a.z, c.z, k));
    this.footing(spot, (a.flags & c.flags & FLAG.grounded) > 0 && !(s.flags & (FLAG.zen | FLAG.fly)));
    const jump = !this.placed || Math.hypot(spot.x - this.pos.x, spot.z - this.pos.z) > 5;
    this.pos.copy(spot);
    this.yaw = lerpAngle(a.yaw, c.yaw, Math.min(1, k));
    if (jump) { this.prev.copy(this.pos); this.prevYaw = this.yaw; this.placed = true; for (const q of this.rig.cloths) q.reset(); }
    const fresh = performance.now() - this.heard < this.pace.stale, alive = (s.flags & FLAG.alive) > 0 && fresh;
    const out = (s.flags & FLAG.out) > 0;
    if (alive !== this.alive) this.setAlive(alive, fresh && !out);
    // Người đứng ngoài xem thì ẩn hẳn, không nằm lại như người vừa ngã
    if (out && this.rig.root.visible) this.rig.setVisible(false);
    this.flags = s.flags;
    Object.assign(this, { hp: s.hp, maxHp: s.maxHp, posture: s.posture, maxPosture: s.maxPosture, kills: s.kills, deaths: s.deaths, element: ELEMENTS[s.element], brokenT: s.flags & FLAG.broken ? 0.5 : 0, grounded: (s.flags & FLAG.grounded) > 0 });
    Object.assign(this.loco, { speed: lerp(a.speed, c.speed, Math.min(1, k)), dirX: s.dirX, dirZ: s.dirZ, vy: s.vy, grounded: this.grounded, guard: (s.flags & FLAG.guard) > 0, combat: (s.flags & FLAG.combat) > 0 });
    while (this.queue.length && this.queue[0][1] <= now) {
      const e = this.queue.shift() as NetEvent;
      // Trễ quá một giây thì bỏ đòn và hiệu ứng, chỉ giữ tư thế để không bị kẹt dáng cũ
      if (now - e[1] < 1000 || e[2] === 'p' || e[2] === 'f' || e[2] === 's') this.apply(e);
    }
    if (this.attack && this.tickAttack(dt) === 'active') this.ctx.sound(this.attack.def.kind === 'normal' ? 'slash' : 'slashHeavy', this.pos, 0.8);
  }
  private readonly spot = new THREE.Vector3();
  /** Hình của người khác không bao giờ lọt khỏi vòng võ đài hay chìm dưới mặt đất của máy mình. walking: chân đang chạm đất nên bám đúng mặt dốc, còn bay và thiền lơ lửng thì giữ độ cao. */
  private footing(p: THREE.Vector3, walking: boolean): void {
    const { collision } = this.ctx, { ring } = collision;
    if (ring) { const dx = p.x - ring.x, dz = p.z - ring.z, d = Math.hypot(dx, dz), max = ring.r - this.radius; if (d > max) { p.x = ring.x + (dx / d) * max; p.z = ring.z + (dz / d) * max; } }
    const ground = collision.heightAt(p.x, p.z);
    p.y = walking && Math.abs(p.y - ground) < 0.4 ? ground : Math.max(p.y, ground);
  }
  private setAlive(on: boolean, fresh: boolean): void {
    this.alive = on;
    this.alerted = on;
    this.attack = null;
    this.rig.dissolve.value = 0;
    this.rig.setVisible(on || fresh);
    if (on) this.rig.stop(0.05);
    else if (fresh) { this.rig.playFor('death', 1.6, true); this.ctx.sound('death', this.pos); }
  }
  private apply(e: NetEvent): void {
    const [, , kind, ...v] = e, n = (i: number, hi = 5): number => Math.max(0, Math.min(hi, Number(v[i]) || 0)), clip = String(v[0]) as ClipName;
    if (kind === 'a') { const d = ATTACKS[String(v[0])]; if (d && this.alive) this.startAttack(d, Math.max(0.5, n(1, 3))); }
    else if (kind === 'p') { if (Object.hasOwn(CLIPS, clip)) { this.attack = null; this.rig.play(clip, n(1), n(2), n(3), n(4, 1)); } }
    else if (kind === 'f') { if (Object.hasOwn(CLIPS, clip)) { this.attack = null; this.rig.playFor(clip, n(1), v[2] === 1, n(3, 1)); } }
    else if (kind === 's') { this.attack = null; this.rig.stop(n(0, 1)); }
    else this.onEvent(this, e);
  }
  // Mọi phán quyết nằm ở máy kia
  protected override limitLunge(): number { return 0; }
  override addPosture(): boolean { return false; }
  override onBroken(): void { /* máy kia quyết định */ }
  override mimic(): void { /* máy kia quyết định */ }
  override onHurt(): void { /* máy kia quyết định */ }
  override onDeath(): void { /* máy kia quyết định */ }
  override recoverFromBroken(): void { /* máy kia quyết định */ }
}
