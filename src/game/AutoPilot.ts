import type { ArmsId } from '../core/arms';
import { SKILLS } from '../core/balance';
import { reachOf } from '../core/heroArts';
import { routeOn, siteAt, type SiteId } from '../core/sites';
import { siteOf } from '../core/cave';
import { SLOTS, type Action } from '../engine/InputManager';
import type { ActiveAttack } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { Encounters } from './Encounters';
import type { Tower } from './Tower';
import type { GameContext } from './context';

export interface PilotHost extends GameContext { readonly state: string; readonly encounters: Encounters; readonly tower: Tower | null; readonly town: unknown; readonly inCombat: boolean }
/** Tay lái tự động. miss: phần đòn địch mà nó phản xạ không kịp, để treo máy không bao giờ hơn người chơi giỏi. */
export const PILOT = { miss: 0.34, react: 0.13, /** Người chơi buông tay chừng này giây thì lái tiếp. */ yield: 1.4, drink: 0.38, /** Dưới mức này thì ngồi thiền trước khi đi tiếp. */ rest: 0.62, restTo: 0.96, /** Bảng kết quả tự bấm sau chừng này giây. */ board: 4, /** Thua liền chừng này lượt thì dừng. */ giveUp: 14 } as const;
/** Khoảng cách nên dùng E (từ, tới) và tầm của R. Cung và trượng dùng E để thoát khi bị áp sát. */
const REACH: Record<ArmsId, readonly [number, number, number]> = { kiem: [4.5, 9, 9], thuong: [3.5, 9, 4.2], trong: [3, 7, 9], song: [2.5, 10, 7], cung: [-1, 3.6, 14], truong: [-1, 3.2, 12], phi: [1, 7.5, 11] };

/**
 * Tự động đánh: đọc trận đang diễn ra rồi bấm đúng những nút người chơi có, qua InputManager.
 * Không được đụng thẳng vào máu, vị trí hay phần thưởng.
 */
export class AutoPilot {
  on = false;
  /** Sổ của lần treo máy này. */
  runs = 0; wins = 0; private streak = 0;
  private hand = 0; private think = 0; private side = 1; private strafe = 0;
  private wp = -1; private way: { x: number; z: number; r: number }[] = []; private trail = ''; private stuck = 0; private lastX = 0; private lastZ = 0; private detour = 0; private jammed = 0;
  private resting = false; private dodgeT = 0; private dodgeX = 0; private dodgeZ = 0;
  private readonly seen = new WeakSet<object>();
  constructor(private readonly g: PilotHost) {}

  /** Nơi người chơi chỉ trên bản đồ. Tự chạy tới đó dù có đang treo máy hay không. */
  goal: { x: number; z: number } | null = null;
  /** Địch đang nhắm, để camera nhìn theo khi không khóa ai. */
  foe: Enemy | null = null;
  walk(x: number, z: number): void { this.goal = { x, z }; this.wp = -1; this.hand = 0; this.jams = 0; }
  private jams = 0;
  toggle(on = !this.on): void {
    this.on = on; this.release();
    this.runs = this.wins = this.streak = 0; this.wp = -1; this.resting = false; this.hand = 0;
  }
  /** Ghi một lượt vừa xong. Trả false khi nên dừng vì thua mãi. */
  score(won: boolean): boolean { this.runs++; if (won) { this.wins++; this.streak = 0; } else this.streak++; return this.streak < PILOT.giveUp; }
  /** Khu vừa dựng lại từ đầu. */
  restart(): void { this.wp = -1; this.goal = null; this.resting = false; this.release(); }
  private release(): void { const p = this.g.input.pilot; p.f = p.r = 0; p.sprint = p.guard = false; }
  private press(a: Action): void { this.g.input.press(a); }
  /** Đi theo hướng (x, z) của thế giới, đổi sang hướng cần gạt theo camera. */
  private steer(x: number, z: number, sprint = false): void {
    const d = Math.hypot(x, z), p = this.g.input.pilot, y = this.g.cam.yaw;
    if (d < 1e-3) { p.f = p.r = 0; return; }
    p.f = (x * Math.sin(y) + z * Math.cos(y)) / d; p.r = (-x * Math.cos(y) + z * Math.sin(y)) / d; p.sprint = sprint;
  }

  /** Chạy trước Player.update, mỗi nhịp mô phỏng. */
  update(dt: number): void {
    const { g } = this, { player: me, input } = g, l = g.vfx.blasts;
    for (let i = l.length - 1; i >= 0; i--) if ((l[i].left -= dt) <= 0) l.splice(i, 1);
    const was = this.foe; this.foe = null; me.quarry = null;
    if (!this.on && !this.goal) return;
    this.release();
    if (g.state !== 'playing' || g.duel || !me.alive || (g.town && !this.goal)) return;
    if (input.steering) { this.hand = PILOT.yield; this.wp = -1; this.goal = null; }
    if (this.hand > 0) { this.hand -= dt; return; }
    this.think -= dt; this.dodgeT -= dt; this.strafe -= dt; this.detour -= dt;
    if (me.state === 'drink' || me.state === 'dodge') return;
    const foes = g.enemies.filter((e) => e.alive && e.alerted && e.distTo(me.pos) < 30);
    if (foes.length) { this.resting = false; this.foe = was?.alive ? was : null; if (this.on) this.fight(foes); else this.goal = null; return; }
    if (this.goal) {
      const t = this.goal; this.follow(t.x, t.z, dt);
      if (Math.hypot(t.x - me.pos.x, t.z - me.pos.z) < 1.5 || this.jams > 5) { this.goal = null; this.release(); }
      return;
    }
    this.travel(dt);
  }

  // ───────────── Trong trận ─────────────
  private fight(foes: Enemy[]): void {
    const { g } = this, me = g.player;
    if (this.dodgeT > 0) { this.steer(this.dodgeX, this.dodgeZ, true); return; }
    if (this.evade(foes)) return;
    const open = foes.filter((e) => e.stealth < 0.7), near = (l: Enemy[]): Enemy | null => l.reduce<Enemy | null>((b, e) => (!b || me.distTo(e.pos) < me.distTo(b.pos) ? e : b), null);
    // Dọn quân lẻ trước rồi mới tới Boss, trừ khi Boss đang gãy thế
    const broken = open.find((e) => e.def.boss && e.brokenT > 0), foe = broken ?? near(open.filter((e) => !e.def.boss && me.distTo(e.pos) < 14)) ?? near(open);
    this.foe = foe;
    if (!foe) { this.steer(-(me.pos.x - foes[0].pos.x), -(me.pos.z - foes[0].pos.z)); return; }
    me.quarry = foe;
    const d = me.distTo(foe.pos) - foe.radius, dx = foe.pos.x - me.pos.x, dz = foe.pos.z - me.pos.z, { arms } = me, far = !!arms.shots, tight = foes.some((e) => e.attack && me.distTo(e.pos) < 4);
    if (me.hp < me.maxHp * PILOT.drink && me.potions > 0 && !tight) { this.press('potion'); return; }
    if (me.edge && me.element !== me.edge && this.think <= 0) { this.press('element'); this.think = 0.1; }
    // Đánh xa giữ khoảng cách và đi vòng, cận chiến áp sát
    // Chiêu Q tầm ngắn của người đánh xa (vòng hoa quanh thân): đang rảnh chiêu thì áp vào tung rồi lại lùi ra
    const want = far ? arms.range * 0.8 : arms.range + 0.35, reach = reachOf(arms.hero), dive = far && reach < arms.range * 0.45 && me.skills.has('wave') && g.skills.cooldowns.wave <= 0 && me.mp > me.maxMp * 0.35 && me.hp > me.maxHp * 0.35;
    if (dive && d > reach - 0.6) this.steer(dx, dz, true);
    else if (dive) this.steer(0, 0);
    else if (far && d < arms.range * 0.45) this.steer(-dx + dz * this.side * 0.9, -dz - dx * this.side * 0.9, true);
    else if (d > want) this.steer(dx, dz, d > want + 4);
    else if (far) { if (this.strafe <= 0) { this.strafe = 1.2 + Math.random(); this.side = -this.side; } this.steer(dz * this.side, -dx * this.side); }
    if (this.think > 0) return;
    this.think = 0.1 + Math.random() * 0.16;
    const many = foes.length > 1 || foe.def.boss, a = this.skill(foe, d, many);
    if (a) this.press(a);
    else if (d < (far ? arms.range * 1.1 : arms.range + 0.7)) this.press('attack');
  }
  /** Chiêu nào đang rảnh và đáng dùng lúc này. */
  private skill(foe: Enemy, d: number, many: boolean): Action | null {
    const me = this.g.player, cd = this.g.skills.cooldowns, spare = me.mp / me.maxMp;
    const ready = (id: keyof typeof SKILLS, keep = 0): boolean => cd[id] <= 0 && me.mp >= SKILLS[id].mp * me.costMul + keep;
    if (foe.hp < me.attackPower * 1.4 && !foe.def.boss && foe.hp < foe.maxHp * 0.3) return null;
    if (d < 11 && Math.random() < 0.55) for (let i = 0; i < SLOTS.length; i++) { const id = me.carried[i]; if (id && ready(id) && (many || SKILLS[id].cooldown < 9)) return SLOTS[i]; }
    // Tầm hữu hiệu của E và R khác nhau theo binh khí
    const [near, far, ult] = REACH[me.arms.id];
    if (many && d < ult && me.skills.has('swords') && ready('swords')) return 'swords';
    if (me.skills.has('wave') && d < reachOf(me.arms.hero) && ready('wave') && spare > 0.3) return 'wave';
    if (me.skills.has('dash') && d > near && d < far && ready('dash', 10)) return 'dash';
    return null;
  }
  /** Đòn sắp trúng, đạn sắp tới, vòng sắp nổ dưới chân: đỡ hoặc né. */
  private evade(foes: Enemy[]): boolean {
    const { g } = this, me = g.player, busy = (k: object): boolean => { if (this.seen.has(k)) return true; this.seen.add(k); return Math.random() < PILOT.miss; };
    for (const c of g.vfx.blasts) if (Math.hypot(c.x - me.pos.x, c.z - me.pos.z) < c.r + 0.4 && c.left > 0 && c.left < 0.75) {
      if (busy(c)) continue;
      const x = me.pos.x - c.x, z = me.pos.z - c.z, k = Math.hypot(x, z);
      this.leave(k > 0.2 ? x : this.side, k > 0.2 ? z : 0.4, 0.4, c.left < 0.4); return true;
    }
    for (const e of foes) {
      const k: ActiveAttack | null = e.attack;
      if (!k || k.phase !== 'windup' || k.def.projectile) continue;
      const left = k.windup - k.t;
      if (left > PILOT.react || me.distTo(e.pos) - (k.def.lunge + k.def.range + (k.def.aoe?.radius ?? 0)) > 0.9 || busy(k)) continue;
      if (k.def.kind === 'danger') { this.side = -this.side; const x = me.pos.x - e.pos.x, z = me.pos.z - e.pos.z; this.leave(z * this.side + x * 0.5, -x * this.side + z * 0.5, 0.25, true); }
      else this.press('guard');
      return true;
    }
    for (const s of g.projectiles.shots) if (s.active && s.src.team === 'enemy' && !s.reflected && !s.ghost && Math.hypot(s.pos.x - me.pos.x, s.pos.z - me.pos.z) < 2.6 && !busy(s.spec)) { this.press('guard'); return true; }
    return false;
  }
  private leave(x: number, z: number, t: number, roll: boolean): void { this.dodgeX = x; this.dodgeZ = z; this.dodgeT = t; this.steer(x, z, true); if (roll) this.press('dodge'); }

  // ───────────── Ngoài trận ─────────────
  private travel(dt: number): void {
    const { g } = this, me = g.player;
    if (g.tower) { if (g.tower.resting) { if (me.hp > me.maxHp * PILOT.restTo || g.tower.secondsLeft < 1) this.press('interact'); else this.sit(); } return; }
    if (this.resting || me.hp < me.maxHp * PILOT.rest) {
      this.resting = me.hp < me.maxHp * PILOT.restTo;
      if (this.resting) { this.sit(); return; }
    }
    const { area } = g.world, goal = g.encounters.next ?? (area.portal?.active ? area.portal : null);
    if (!goal) return;
    this.follow(goal.x, goal.z, dt);
    if (goal === area.portal && Math.hypot(goal.x - me.pos.x, goal.z - me.pos.z) < 2.6 && this.think <= 0) { this.think = 1; this.press('interact'); }
  }
  private sit(): void { const me = this.g.player; if (me.state === 'free' && me.grounded && !me.attack && this.think <= 0) { this.think = 0.7; this.press('meditate'); } }
  /** Mặt bằng của nơi đang đứng. */
  private get site(): SiteId | null { const { cave, world } = this.g; return siteAt(world.area.id, cave ? siteOf(cave.meta.c) : null); }
  /** Bám các nút của mặt bằng rồi đi thẳng tới đích. */
  private follow(x: number, z: number, dt: number): void {
    const me = this.g.player, key = `${this.g.world.area.id}:${this.g.cave?.meta.c ?? ''}:${x.toFixed(0)}:${z.toFixed(0)}`, { site } = this;
    if (key !== this.trail) { this.trail = key; this.wp = -1; }
    if (this.wp < 0) { this.wp = 0; this.way = site ? routeOn(site, me.pos.x, me.pos.z, x, z) : [{ x, z, r: 1 }]; }
    while (this.wp < this.way.length - 1 && Math.hypot(this.way[this.wp].x - me.pos.x, this.way[this.wp].z - me.pos.z) < Math.max(1.3, Math.min(2.4, this.way[this.wp].r * 0.5))) this.wp++;
    // Đang đứng giữa bãi đầu tiên thì khỏi quay lại tâm bãi
    const w = this.way, n = w[this.wp]; if (this.wp === 0 && w.length > 1 && Math.hypot(n.x - me.pos.x, n.z - me.pos.z) < n.r && Math.hypot(w[1].x - me.pos.x, w[1].z - me.pos.z) < Math.hypot(w[1].x - n.x, w[1].z - n.z)) this.wp = 1;
    const { x: tx, z: tz } = w[this.wp];
    const dx = tx - me.pos.x, dz = tz - me.pos.z;
    if ((this.stuck += dt) > 0.8) {
      if (Math.hypot(me.pos.x - this.lastX, me.pos.z - this.lastZ) < 0.6) { this.side = -this.side; this.detour = 0.5; this.press('jump'); this.jams++; if (++this.jammed > 3) { this.jammed = 0; this.wp = -1; } } else this.jammed = 0;
      this.stuck = 0; this.lastX = me.pos.x; this.lastZ = me.pos.z;
    }
    if (this.detour > 0) this.steer(dz * this.side + dx * 0.4, -dx * this.side + dz * 0.4, true); else this.steer(dx, dz, true);
    // Camera quay dần theo đường đi để người ngồi xem thấy phía trước
    this.g.cam.lead(Math.atan2(dx, dz));
  }
}
