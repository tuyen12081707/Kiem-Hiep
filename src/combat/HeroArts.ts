import * as THREE from 'three';
import { WAVE } from '../core/balance';
import { HERO_ARTS, isHeroArt, total, type HeroArt, type OwnQ } from '../core/heroArts';
import { clamp01, distToSegment, TAU, wrapAngle } from '../core/math';
import type { ClipName, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import { DIPPER } from '../fx/formShapes';
import type { FormId } from '../fx/Forms';
import type { GameContext } from '../game/context';
import type { ArmsArts } from './ArmsArts';
import type { ArtKit } from './PathArts';

type V3 = THREE.Vector3;
/** Một lần ra chiêu. Sức đánh chốt ngay lúc bấm, vì Kiếm ý chỉ dành cho lần này. */
interface Cast { a: HeroArt; /** Lúc bấm, theo `clock`. */ born: number; mul: number; all: number; /** Màu của chiêu. */ c: THREE.Color; /** Màu ngũ hành đang dùng. */ hot: THREE.Color; yaw: number; foe: Actor | null; sent: Map<Actor, { n: number; at: number }>; marked: Set<Actor> }
/** Khối sát thương bay từ a tới b, quét giữa hai nhịp. `skim`: lướt theo dốc, cách đất chừng ấy; null là bay thẳng. */
interface Flight { a: V3; b: V3; p: V3; t: number; dur: number; wait: number; width: number; skim: number | null; seen: Set<Actor>; hit: (e: Enemy) => boolean | void; step: ((p: V3) => void) | null; end: ((p: V3) => void) | null }
/** Đường sóng tỏa ra hình quạt. */
interface Swell { x: number; z: number; yaw: number; half: number; range: number; t: number; dur: number; seen: Set<Actor>; hit: (e: Enemy) => void }
/** Vật tự đuổi: phi kiếm say, hồ hỏa. `orbit` là quỹ đạo lúc còn chờ. */
interface Chaser { q: Cast; i: number; pos: V3; vel: V3; e: Actor | null; wait: number; life: number; turn: number; sway: number; t: number; range: number; orbit: ((t: number, p: V3) => void) | null; body: { set(p: V3, vel: V3, t: number): void; end(): void }; go: (() => void) | null }
/** Bị rễ cây trói tại chỗ. */
interface Bind { e: Enemy; x: number; z: number; left: number }
type Extra = Partial<StrikeSpec> & { /** Hệ số thay cho `hits[i]`. */ k?: number };

const DUSTY = new THREE.Color(0.4, 0.42, 0.36), BLOOD = new THREE.Color(1, 0.08, 0.1), JADE = new THREE.Color(0.24, 0.95, 0.62), GOLD = new THREE.Color(1.05, 0.58, 0.11);
/** Vòng lớn sát người dùng màu trầm, để sáng quá thì cháy trắng cả màn hình. */
const DIM = new THREE.Color();
const COLORS = Object.fromEntries(Object.entries(HERO_ARTS).map(([id, a]) => [id, new THREE.Color(a.color)])) as Record<string, THREE.Color>;
/** Tỷ thí: đối thủ thật ăn trọn chiêu trong một hai lần trúng, giữ thấp hơn một chút so với đánh quái đứng yên. */
const DUEL = { share: 0.8, gap: 0.5 };

/** Chiêu Q riêng của từng nhân vật. Con số ở `core/heroArts.ts`, hình ở `fx/Forms.ts`. Phần gắn với thân (đang múa, đang đấm) mất khi bị ngắt, phần đã phóng ra thì vẫn chạy nốt. */
export class HeroArts {
  private clock = 0;
  private flights: Flight[] = [];
  private swells: Swell[] = [];
  private chasers: Chaser[] = [];
  private binds: Bind[] = [];
  private stance: { left: number; q: Cast } | null = null;
  private walk: { left: number; speed: number } | null = null;
  /** Tỷ thí: phần máu được hút khi máy kia báo trúng. */
  private thirst = 0;
  /** Hình đang bám theo người, tắt khi bị ngắt. */
  private worn: (() => void)[] = [];
  constructor(private readonly ctx: GameContext, private readonly kit: ArtKit, private readonly arms: ArmsArts) {}

  /** Đang lắng nghe: đòn nào tới cũng gạt được. */
  get listening(): boolean { return this.stance !== null; }
  /** Ra chiêu. Trả về false nếu nhân vật này dùng chiêu gốc của binh khí. */
  cast(): boolean {
    const { player } = this.ctx, id = player.arms.hero;
    if (!isHeroArt(id)) return false;
    const a: HeroArt = HERO_ARTS[id];
    if (a.old) return false;
    const q: Cast = { a, born: this.clock, mul: player.powerOf('wave'), all: total(a), c: COLORS[id], hot: this.kit.hot(player.element), yaw: 0, foe: null, sent: new Map(), marked: new Set() };
    player.rig.setGlow(3);
    this[id as OwnQ](q);
    return true;
  }
  reset(): void { this.interrupt(); this.thirst = 0; this.flights.length = this.swells.length = this.binds.length = 0; for (const s of this.chasers) s.body.end(); this.chasers.length = 0; }
  interrupt(): void {
    this.stance = null; this.walk = null;
    for (const f of this.worn) f();
    this.worn.length = 0;
    // Hồ hỏa còn quay quanh thân thì tan, đốm đã phóng thì bay tiếp
    for (let i = this.chasers.length - 1; i >= 0; i--) if (this.chasers[i].wait > 0) { this.chasers[i].body.end(); this.chasers.splice(i, 1); }
  }

  // ───────────── Đồ nghề ─────────────
  private y(x: number, z: number): number { return this.ctx.collision.heightAt(x, z); }
  private at(x: number, z: number, up = 0): V3 { return new THREE.Vector3(x, this.y(x, z) + up, z); }
  /** Điểm cách người chơi `d` về hướng yaw, lệch ngang `side` (dương là bên trái màn hình của nhân vật). */
  private from(yaw: number, d: number, up: number, side = 0): V3 { const { pos } = this.ctx.player; return new THREE.Vector3(pos.x + Math.sin(yaw) * d + Math.cos(yaw) * side, pos.y + up, pos.z + Math.cos(yaw) * d - Math.sin(yaw) * side); }
  private show(id: FormId, a: V3, b: V3, size: number, dur: number, c: THREE.Color): () => void { return this.ctx.spells.forms.show(id, a, b, size, dur, c, this.ctx.player); }
  /** Hình bám theo người, tự tắt khi bị ngắt. */
  private wear(id: FormId, up: number, size: number, dur: number, q: Cast): void { const p = this.ctx.player.pos.clone(); p.y += up; this.worn.push(this.show(id, p, this.from(q.yaw, 1, up), size, dur, q.c)); }
  /** Việc còn gắn với thân: bị ngắt thì thôi, và chưa xong thì chưa hủy động tác được. */
  private body(t: number, run: () => void): void { this.kit.after(t, run, true); }
  /** Việc đã phóng ra khỏi tay. */
  private free(t: number, run: () => void): void { this.kit.after(t, run); }
  /** `n` nhịp cách nhau `gap`, nhịp đầu ra tay ở giây `t`. Bị ngắt trước lúc đó thì mất cả chiêu, ra tay rồi thì chạy nốt. */
  private release(t: number, n: number, gap: number, run: (i: number) => void): void { this.body(t, () => { this.unglow(); run(0); for (let i = 1; i < n; i++) this.free(gap * i, () => run(i)); }); }
  /** Ngắm rồi đứng vào thế ra chiêu. */
  private pose(q: Cast, range: number, clip: ClipName, time: number, wind: number, act: number, armor = false): void {
    const { player } = this.ctx;
    this.worn.length = 0;
    q.foe = player.aimAssist(range);
    if (q.foe && player.distTo(q.foe.pos) > range + 2) q.foe = null;
    q.yaw = player.yaw;
    player.beginCast(time, armor);
    player.rig.play(clip, wind, act, Math.max(0.12, time - wind - act));
  }
  private unglow(): void { this.ctx.player.rig.setGlow(0); }
  /** Dưới chân mục tiêu, không có ai thì trước mặt. */
  private spot(q: Cast, ahead: number): V3 { if (q.foe?.alive) return this.at(q.foe.pos.x, q.foe.pos.z); const p = this.from(q.yaw, ahead, 0); this.ctx.collision.resolve(p, 0.3); return this.at(p.x, p.z); }
  /** Đi thẳng được bao xa trước khi đụng tường. */
  private clear(yaw: number, range: number): number { const { player, collision } = this.ctx, { x, z } = player.pos; for (let d = 1; d <= range; d += 0.5) if (!collision.lineClear(x, z, x + Math.sin(yaw) * d, z + Math.cos(yaw) * d)) return Math.max(0.8, d - 0.5); return range; }
  private foes(): Enemy[] { return this.ctx.enemies.filter((e) => e.alive); }
  private low(e: Enemy): boolean { return e.pos.y - this.y(e.pos.x, e.pos.z) < 1.7; }

  /** Nhát thứ i của chiêu trúng e. Người thật có khoảng miễn thương sau mỗi lần trúng, nên với họ dồn cả chiêu vào một hai lần, tránh được lần đầu thì thoát cả nhịp đó. */
  private hit(q: Cast, e: Actor, i: number, stop = 0.02, more: Extra = {}): boolean {
    if (!e.alive) return false;
    const { player, combat } = this.ctx, { k: own, ...rest } = more, duel = q.a.duel ?? 1;
    let k = own ?? q.a.hits[i], part = own ? 1 : k / q.all;
    if (e.remote) {
      if (this.clock - q.born < (q.a.late ?? 0)) return false;
      const s = q.sent.get(e);
      if (s && (s.n >= duel || this.clock - s.at < DUEL.gap)) return false;
      q.sent.set(e, { n: (s?.n ?? 0) + 1, at: this.clock });
      k = (Math.max(q.all, own ?? 0) * DUEL.share) / duel; part = 1 / duel; this.thirst = rest.leech ?? 0;
    }
    const p = e.center(new THREE.Vector3());
    combat.strike(player, e, { id: 'wave', kind: 'normal', damage: 1, posture: WAVE.posture * part, knockback: WAVE.knockback * part, hitStop: stop, ranged: true, ...rest }, k * q.mul, p);
    // Linh ấn của trượng: mỗi chiêu chỉ để lại một ấn cho mỗi người
    if (!q.marked.has(e)) { q.marked.add(e); this.arms.onOrb(e); }
    return true;
  }
  /** Máy người bị đánh báo về mất `damage` máu: hút phần của chiêu vừa trúng, cùng mức trần với lúc đánh quái. Họ né hay gạt được cũng phải gọi, để phần này không dồn sang đòn sau. */
  drink(damage: number): number { const k = this.thirst; this.thirst = 0; return Math.min(this.ctx.player.maxHp * 0.06, damage * k); }
  /** Mọi kẻ đứng trong vòng tròn. */
  private burst(q: Cast, x: number, z: number, r: number, i: number, stop = 0.03, more?: Extra, seen?: Set<Actor>): Enemy[] {
    return this.foes().filter((e) => !seen?.has(e) && this.low(e) && Math.hypot(e.pos.x - x, e.pos.z - z) < r + e.radius).filter((e) => { const ok = this.hit(q, e, i, stop, more); if (ok) seen?.add(e); return ok; });
  }
  private fly(a: V3, b: V3, dur: number, width: number, hit: Flight['hit'], o: { wait?: number; skim?: number; step?: (p: V3) => void; end?: (p: V3) => void; seen?: Set<Actor> } = {}): void { this.flights.push({ a, b, p: a.clone(), t: 0, dur, wait: o.wait ?? 0, width, skim: o.skim ?? null, seen: o.seen ?? new Set(), hit, step: o.step ?? null, end: o.end ?? null }); }
  private quake(p: V3, r: number, c: THREE.Color, shake: number, dust = 14): void { const { vfx, cam } = this.ctx; vfx.ring(p.x, p.y + 0.05, p.z, r, r > 2 ? DIM.copy(c).multiplyScalar(0.4) : c, 0.4); vfx.dust(p.x, p.y, p.z, dust, r, DUSTY, 0.4); if (shake) cam.shake(shake); }
  /** Kéo quái vào sát người. Người thật, Boss và quái của trưởng đội thì chừa ra. */
  private loose(e: Enemy): boolean { return e.alive && !e.remote && !e.guided && !e.def.boss; }

  // ───────────── Trường kiếm ─────────────
  private nguyet(q: Cast): void {
    const a = HERO_ARTS.nguyet, { player, cam, vfx } = this.ctx;
    this.pose(q, 14, 'spin', a.first + a.gap * 2 + 0.24, a.first, a.gap * 2);
    [1, -1, 0].forEach((s, i) => this.body(a.first + a.gap * i, () => {
      if (q.foe?.alive) q.yaw = player.yaw = player.yawTo(q.foe.pos);
      // Hai vầng đầu lượn từ hai bên vào, cắt nhau ngay chỗ mục tiêu
      const big = i === 2, size = a.width * (big ? a.last : 1), far = Math.min(8, q.foe?.alive ? player.distTo(q.foe.pos) : 6), start = this.from(q.yaw, big ? 0.8 : 0.2, 1.15, s * a.side), dir = Math.atan2(player.pos.x + Math.sin(q.yaw) * far - start.x, player.pos.z + Math.cos(q.yaw) * far - start.z), len = this.clear(q.yaw, a.range), end = start.clone().add(new THREE.Vector3(Math.sin(dir) * len, 0, Math.cos(dir) * len)), dur = len / a.speed;
      this.show('moon', start, end, size, dur, q.c);
      this.fly(start, end, dur, size * 0.95, (e) => { this.hit(q, e, i, big ? 0.07 : 0.03); }, { skim: 1.15, step: (p) => vfx.particle(p.x, p.y, p.z, 0, 0.4, 0, q.c, 0.07, 0.4, 0, 1, true, 1) });
      this.ctx.sound(big ? 'slashHeavy' : 'slash', undefined, 0.9, i); this.ctx.sound('wave', undefined, big ? 0.7 : 0.35); cam.kick(big ? 5 : 2);
      if (big) this.unglow();
    }));
  }
  private han(q: Cast): void {
    const a = HERO_ARTS.han, { vfx, cam, player } = this.ctx, seen = new Set<Actor>();
    this.pose(q, 11, 'chop', 0.58, a.first, 0.12);
    this.body(a.first, () => {
      const x = player.pos.x, z = player.pos.z, s = Math.sin(q.yaw), c = Math.cos(q.yaw), reach = this.clear(q.yaw, 1.5 + a.step * a.count);
      this.unglow(); this.ctx.sound('swordFall', undefined, 0.8); cam.kick(4);
      for (let i = 0; i < a.count; i++) this.free(i * a.gap, () => {
        const d = 1.5 + a.step * i, k = i / (a.count - 1), side = (i % 2 ? 0.32 : -0.32) * (1 - k), p = this.at(x + s * d + c * side, z + c * d - s * side);
        if (d > reach) return;
        this.show('crystal', p, this.at(p.x + s, p.z + c), 1.45 + k * 1.25, 0.95 + k * 0.25, q.c);
        vfx.dust(p.x, p.y, p.z, 5, 0.8, q.c, 0.22); vfx.sparks(p.setY(p.y + 0.8), q.c, 8, 5);
        if (i % 2 === 0) this.ctx.sound('block', p, 0.35); cam.shake(0.1 + k * 0.14);
        for (const e of this.burst(q, p.x, p.z, a.width, 0, 0.05, { knockback: 1 }, seen)) if (!e.remote && !e.guided) this.kit.chillFor(e);
      });
    });
  }
  private hanh(q: Cast): void {
    const a = HERO_ARTS.hanh, { player, vfx, cam } = this.ctx, cut: Enemy[] = [];
    this.pose(q, 9, 'dash', a.crouch + a.rush + a.sheathe + 0.16, a.crouch, a.rush, true);
    this.ctx.sound('stealth', undefined, 0.6); vfx.aura(player.pos, q.c, 12, 1.2, true);
    this.body(a.crouch, () => {
      const start = player.pos.clone(), far = this.clear(q.yaw, q.foe?.alive ? Math.max(4.2, Math.min(a.dist, player.distTo(q.foe.pos) + 2.6)) : a.dist);
      this.arms.safe(a.rush + 0.12); this.ctx.sound('dash'); cam.kick(8); this.ctx.engine.rushBlur(0.8);
      this.arms.go({ time: a.rush, dist: far, yaw: q.yaw, width: a.width, color: q.c, onHit: (e) => { cut.push(e); }, onEnd: () => {
        player.rig.play('retreat', a.sheathe, 0.06, 0.2);
        const end = player.pos.clone(), mid = 1.05;
        start.y += mid; end.y += mid;
        this.show('slit', start, end, 0.28, a.sheathe, q.c);
        this.body(a.sheathe, () => { this.ctx.sound('parry', undefined, 0.35); this.unglow(); });
        // Tra đao vào vỏ rồi vết chém mới nổ
        this.free(a.sheathe + 0.04, () => {
          this.show('slit', start, end, 0.8, 0.42, q.c); this.ctx.sound('slashHeavy', undefined, 1.1); cam.shake(0.32);
          cut.forEach((e, n) => { if (!e.alive) return; const w = q.yaw + Math.PI / 2 + (n % 2 ? 0.5 : -0.5), p = e.center(new THREE.Vector3()), o = new THREE.Vector3(Math.sin(w) * 1.7, 0.6, Math.cos(w) * 1.7); this.show('slit', p.clone().sub(o), p.clone().add(o), 0.95, 0.4, q.c); vfx.sparks(p, q.c, 12, 9); this.hit(q, e, 0, 0.09); });
        });
      } });
    });
  }
  private van(q: Cast): void {
    const a = HERO_ARTS.van, { player, spells, vfx } = this.ctx;
    this.pose(q, a.range, 'drink', a.first + a.gap * 2 + 0.22, 0.14, 0.2);
    this.wear('gourd', 0, 0.85, a.first + 0.22, q); this.ctx.sound('drink', undefined, 0.8);
    this.body(0.2, () => { player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * a.sip)); vfx.aura(player.pos, JADE, 14, 0.9, true); });
    a.hits.forEach((_, i) => this.body(a.first + a.gap * i, () => {
      const w = q.yaw + [0.75, -0.8, 0.15][i], pos = this.from(w, 0.7, 1.5 + (i % 2) * 0.35), id = spells.take(q.c), e = this.pick(q, a.range);
      if (i === 0) player.rig.play('waveCast', 0.04, 0.16, 0.24);
      this.chasers.push({ q, i, pos, vel: new THREE.Vector3(Math.sin(w), 0.35, Math.cos(w)).multiplyScalar(a.speed), e, wait: 0, life: a.life, turn: 5.2, sway: 5.5, t: i * 2.1, range: a.range, orbit: null, go: null, body: { set: (p, v) => spells.pose(id, p, v, 1.5), end: () => spells.drop(id) } });
      if (e) { const to = e.center(new THREE.Vector3()); (this.ctx.duel ?? this.ctx.cave)?.trace(pos, to, pos.distanceTo(to) / a.speed, 0, q.c); }
      this.ctx.sound('slash', undefined, 0.7, i); vfx.sparks(pos, q.c, 8, 4);
      if (i === 2) this.unglow();
    }));
  }
  private mu(q: Cast): void {
    const a = HERO_ARTS.mu, { player } = this.ctx;
    this.pose(q, 6, 'seal', a.wait + 0.3, 0.1, a.wait, false);
    player.rig.playFor('parry', a.wait + 0.05, true);
    this.wear('echo', 0, 1.55, a.wait + 0.05, q); this.ctx.sound('stealth', undefined, 0.9);
    this.stance = { left: a.wait, q };
  }
  /** Có đòn chạm vào thế lắng nghe: chém trả quanh thân. */
  answer(): void { const s = this.stance; if (!s) return; this.stance = null; this.sweep(s.q, true); }
  private sweep(q: Cast, answer: boolean): void {
    const a = HERO_ARTS.mu, { player, cam, engine } = this.ctx, r = answer ? a.wide : a.radius;
    for (const f of this.worn) f(); this.worn.length = 0;
    player.beginCast(0.42, answer); player.rig.play('spin', 0.05, 0.16, 0.2); this.arms.safe(answer ? 0.35 : 0);
    this.body(0.06, () => {
      const p = player.pos;
      this.wear('arc', 0.85, r, answer ? 0.5 : 0.4, q); if (answer) this.show('arc', p.clone().setY(p.y + 1.35), this.from(q.yaw + 2, 1, 1.35), r * 0.72, 0.42, GOLD);
      this.quake(p.clone(), r, answer ? GOLD : q.c, answer ? 0.5 : 0.2, answer ? 22 : 10); this.ctx.sound('slashHeavy', undefined, answer ? 1.3 : 0.9); if (answer) { cam.kick(7); engine.slowMotion(0.12, 0.5); }
      this.burst(q, p.x, p.z, r, 0, answer ? 0.1 : 0.05, answer ? { k: a.answer, posture: 40, knockback: 6 } : { knockback: 2 }); this.unglow();
    });
  }
  private vuky(q: Cast): void {
    const a = HERO_ARTS.vuky, { player, vfx } = this.ctx, time = a.first + a.gap * (a.hits.length - 1) + 0.2;
    this.pose(q, 5, 'spin', time, a.first, a.gap);
    this.wear('whirl', 0, a.radius * 0.98, time + 0.05, q); this.walk = { left: time, speed: a.walk };
    a.hits.forEach((_, i) => this.body(a.first + a.gap * i, () => {
      const p = player.pos;
      if (i) player.rig.play('spin', 0.02, a.gap, i === a.hits.length - 1 ? 0.2 : 0.02, 0.02);
      this.burst(q, p.x, p.z, a.radius, i, 0.014, { knockback: 0.2 });
      this.ctx.sound(i === a.hits.length - 1 ? 'slashHeavy' : 'slash', undefined, 0.7, i % 3); vfx.dust(p.x, p.y, p.z, 5, a.radius * 0.7, q.c, 0.14);
      if (i === a.hits.length - 1) { this.unglow(); vfx.ring(p.x, p.y + 0.05, p.z, a.radius, q.c, 0.35); }
    }));
  }
  private lang(q: Cast): void {
    const a = HERO_ARTS.lang, { player, cam, vfx } = this.ctx;
    this.pose(q, a.range + 2, 'chop', a.leap + 0.36, a.leap, 0.08, true);
    const gap = q.foe ? player.distTo(q.foe.pos) - q.foe.radius - 1.05 : 4.2, dist = Math.max(0.2, Math.min(a.range, gap));
    if (dist > 1.4) { player.vy = 4.4; player.grounded = false; }
    this.ctx.sound('jump'); this.ctx.sound('dash', undefined, 0.6);
    // Báo trước chỗ sẽ đáp xuống
    { const p = this.from(q.yaw, dist + 1.35, 0); vfx.ring(p.x, this.y(p.x, p.z) + 0.05, p.z, a.radius, q.c, a.leap + 0.1); }
    this.arms.go({ time: a.leap, dist, yaw: q.yaw, color: q.c });
    const slash = (i: number, x: number, z: number): void => { const p = this.at(x, z, 0.95); this.show('claw', p.clone().add(new THREE.Vector3(-Math.sin(q.yaw), 0, -Math.cos(q.yaw))), p.clone().add(new THREE.Vector3(Math.sin(q.yaw), 0, Math.cos(q.yaw))), i ? 1.55 : 1.25, 0.34, q.c); this.quake(this.at(x, z), a.radius, q.c, i ? 0.35 : 0.26, 10); this.ctx.sound('slashHeavy', undefined, i ? 1.1 : 0.9); this.burst(q, x, z, a.radius, i, i ? 0.07 : 0.05); };
    let hx = 0, hz = 0;
    this.body(a.leap, () => { this.unglow(); cam.kick(5); const p = this.from(q.yaw, 1.35, 0); hx = p.x; hz = p.z; slash(0, hx, hz);
      // Bóng sói vồ chéo từ bên hông vào đúng chỗ vừa chém, nhìn từ sau lưng thấy trọn cả con
      this.free(a.echo - 0.3, () => {
        if (q.foe?.alive && Math.hypot(q.foe.pos.x - hx, q.foe.pos.z - hz) < 4) { hx = q.foe.pos.x; hz = q.foe.pos.z; }
        const w = q.yaw + 1.05, from = this.at(hx - Math.sin(w) * 5, hz - Math.cos(w) * 5, 0.1), to = this.at(hx, hz, 0.15); this.show('wolf', from, to, 1.5, 0.42, q.c); this.ctx.sound('roar', from, 0.28); vfx.aura(from, q.c, 10, 0.8, false);
        this.free(0.3, () => slash(1, hx, hz));
      });
    });
  }
  // ───────────── Trường thương ─────────────
  private long(q: Cast): void {
    const a = HERO_ARTS.long, { player, vfx, cam } = this.ctx;
    this.pose(q, a.range, 'thrust', a.first + 0.4, a.first, 0.14);
    vfx.aura(player.pos, q.c, 18, 1.4, true); this.ctx.sound('roar', undefined, 0.35);
    this.body(a.first, () => {
      const far = this.clear(q.yaw, a.range), start = this.from(q.yaw, 0.6, 0.6), end = this.from(q.yaw, far, 0.6), size = 1.35, time = (a.time * far) / a.range; let wet = 0;
      this.show('serpent', start, end, size, (time * (far + 4.5 * size)) / (far * 0.86), q.c); this.unglow(); this.ctx.sound('wave', undefined, 1.1); cam.kick(7); cam.shake(0.2);
      this.fly(start, end, time, a.width, (e) => { this.hit(q, e, 0, 0.08); }, { skim: 0.6, step: (p) => { const y = this.y(p.x, p.z); vfx.dust(p.x, y, p.z, 2, 1, q.c, 0.26); if ((wet -= 1) <= 0) { wet = 7; vfx.ring(p.x, y + 0.05, p.z, 1.5, q.c, 0.4); } }, end: (p) => { vfx.sparks(p, q.c, 26, 8); this.quake(this.at(p.x, p.z), 2, q.c, 0.2); } });
    });
  }
  private dong(q: Cast): void {
    const a = HERO_ARTS.dong, { player, vfx, cam } = this.ctx, back = new Set<Actor>();
    this.pose(q, a.range, 'waveCast', a.first + 0.3, a.first, 0.1);
    this.body(a.first, () => {
      const far = this.clear(q.yaw, a.range), start = this.from(q.yaw, 0.8, 1.2), end = this.from(q.yaw, far, 1.05); end.y = this.y(end.x, end.z) + 0.95;
      this.show('spear', start, end, 1.7, a.out + a.stay + a.back, q.c); this.unglow(); this.ctx.sound('bow', undefined, 0.9); this.ctx.sound('wave', undefined, 0.7); cam.kick(6); vfx.ring(start.x, start.y, start.z, 0.9, q.c, 0.25);
      this.fly(start, end, a.out, a.width, (e) => { this.hit(q, e, 0, 0.05, { knockback: 0.6 }); }, { end: (p) => { this.quake(this.at(p.x, p.z), 1.5, q.c, 0.22, 8); vfx.ring(p.x, this.y(p.x, p.z) + 0.08, p.z, 2.1, GOLD, 0.6); this.ctx.sound('swordFall', p); } });
      this.free(a.out + a.stay, () => { const home = player.center(new THREE.Vector3()); this.ctx.sound('dash', end, 0.7); this.fly(end.clone(), home, a.back, a.width, (e) => { this.hit(q, e, 1, 0.05, { knockback: -1.2 }); }, { seen: back, step: () => player.center(home), end: () => { if (!player.alive) return; this.ctx.sound('block', undefined, 0.5); vfx.sparks(home, q.c, 10, 4); } }); });
    });
  }
  // ───────────── Trọng khí ─────────────
  private thiet(q: Cast): void {
    const a = HERO_ARTS.thiet, { player, vfx, cam } = this.ctx;
    this.pose(q, a.range, 'chop', a.first + 0.36, a.first, 0.1, true);
    this.body(a.first, () => {
      const far = this.clear(q.yaw, a.range), start = this.from(q.yaw, 1, 0.5), end = this.from(q.yaw, far, 0.5), { x, z } = player.pos, s = Math.sin(q.yaw), c = Math.cos(q.yaw); let next = 1.6, n = 0;
      this.unglow(); this.quake(this.at(start.x, start.z), 1.9, q.c, 0.4); this.ctx.sound('slam'); cam.kick(8);
      this.fly(start, end, (a.time * far) / a.range, a.width, (e) => { this.hit(q, e, 0, 0.1); }, { skim: 0.5, step: (p) => {
        while (Math.hypot(p.x - x, p.z - z) + 0.6 > next && next < far + 0.6) {
          const k = Math.min(1, n / 6), side = n % 2 ? 0.16 : -0.16, g = this.at(x + s * next + c * side, z + c * next - s * side), w = q.yaw + side * 1.4;
          this.show('rift', g, this.at(g.x + Math.sin(w), g.z + Math.cos(w)), 1.35 + k * 0.75, 0.8 + k * 0.2, q.c); vfx.dust(g.x, g.y, g.z, 7, 1.3, DUSTY, 0.4); cam.shake(0.12 + k * 0.1); if (n % 2 === 0) this.ctx.sound('block', g, 0.4, n);
          next += a.step; n++;
        }
      } });
    });
  }
  private xich(q: Cast): void {
    const a = HERO_ARTS.xich, { player, vfx, cam } = this.ctx;
    this.pose(q, a.range + 1, 'sweep', a.first + 0.44, a.first, 0.16, true);
    player.hp = Math.max(1, player.hp - Math.round(player.maxHp * a.cost)); vfx.aura(player.pos, BLOOD, 22, 1.4, true); vfx.sparks(player.center(), BLOOD, 14, 4, 0.06); this.ctx.sound('hurt', undefined, 0.35);
    this.body(a.first, () => {
      const { x, z } = player.pos;
      this.show('bloodsea', this.at(x, z), this.from(q.yaw, 1, 0), a.range, a.time / 0.5, q.c); this.unglow(); this.ctx.sound('wave', undefined, 1.2); this.ctx.sound('slashHeavy'); cam.kick(6); cam.shake(0.34);
      for (let i = 0; i < 3; i++) this.free(i * 0.09, () => { for (let k = -2; k <= 2; k++) { const w = q.yaw + k * a.half * 0.42, d = 1.6 + i * 1.7; vfx.dust(x + Math.sin(w) * d, player.pos.y, z + Math.cos(w) * d, 2, 0.6, q.c, 0.24); } });
      this.swells.push({ x, z, yaw: q.yaw, half: a.half, range: a.range, t: 0, dur: a.time, seen: new Set(), hit: (e) => { this.hit(q, e, 0, 0.06, { leech: a.leech, knockback: 3 }); vfx.aura(player.pos, BLOOD, 6, 1, true); } });
    });
  }
  private hon(q: Cast): void {
    const a = HERO_ARTS.hon, { player, vfx, cam } = this.ctx;
    this.pose(q, a.radius + 1, 'spin', a.first + a.time + 0.26, a.first, a.time, true);
    this.body(a.first, () => { this.wear('scythe', 0.95, a.radius, a.time + 0.16, q); this.ctx.sound('slashHeavy', undefined, 1.1); cam.kick(4); });
    this.body(a.first + a.time * 0.55, () => {
      const p = player.pos, foes = this.burst(q, p.x, p.z, a.radius, 0, 0.09, { knockback: 0 }).filter((e) => this.loose(e));
      this.quake(p.clone(), a.radius, q.c, 0.3); this.unglow();
      for (const e of foes) vfx.sparks(e.center(new THREE.Vector3()), q.c, 10, 5);
      // Kéo theo từng nhịp nhỏ để vẫn đi qua va chạm
      const n = Math.round(a.drag * 60);
      for (let i = 1; i <= n; i++) this.free(i / 60, () => { for (const e of foes) if (this.loose(e)) { const d = player.distTo(e.pos), want = a.near + e.radius; if (d <= want) continue; const k = (d - want) / (n - i + 1) / d; e.moveBy((player.pos.x - e.pos.x) * k, (player.pos.z - e.pos.z) * k); e.push.set(0, 0, 0); } });
    });
  }
  // ───────────── Pháp trượng ─────────────
  private ho(q: Cast): void {
    const a = HERO_ARTS.ho, { player, spells, vfx } = this.ctx, n = a.hits.length;
    this.pose(q, a.range, 'summon', a.first + 0.42, a.first * 0.8, 0.2);
    this.ctx.sound('stealth', undefined, 1.1); vfx.ring(player.pos.x, player.pos.y + 0.05, player.pos.z, 1.7, q.c, 0.45);
    for (let i = 0; i < n; i++) {
      const pos = player.center(new THREE.Vector3()), form = spells.forms.hold('flame', 0.92, q.c), s: Chaser = {
        q, i, pos, vel: new THREE.Vector3(0, 1, 0), e: null, wait: a.first + a.gap * i, life: a.life, turn: 9, sway: 0, t: 0, range: a.range,
        // Xòe ra sau lưng như năm đuôi cáo rồi mới bay
        orbit: (t, p) => { const w = (i / n) * TAU + t * 5.2, r = 0.5 + 0.9 * clamp01(t / 0.2); player.center(p); p.x += Math.cos(w) * r; p.z += Math.sin(w) * r; p.y += 0.35 + Math.sin(t * 6 + i) * 0.16; },
        body: { set: (p, v) => form.set(p, Math.atan2(v.x, v.z), 0), end: () => form.end() },
        go: () => { s.e = this.pick(q, a.range); const w = (i / n - 0.4) * 1.6 + q.yaw; s.vel.set(Math.sin(w), 0.3, Math.cos(w)).multiplyScalar(a.speed); if (s.e) { const to = s.e.center(new THREE.Vector3()); spells.forms.tell('flame', s.pos, to, 0.92, s.pos.distanceTo(to) / a.speed, q.c); } this.ctx.sound('wave', undefined, 0.3); if (i === n - 1) this.unglow(); },
      };
      this.chasers.push(s);
    }
    // Chưa phóng đốm đầu thì chưa hủy được
    this.body(a.first, () => {});
  }
  private tuyet(q: Cast): void {
    const a = HERO_ARTS.tuyet, { vfx, cam } = this.ctx;
    this.pose(q, a.range, 'seal', 0.62, a.first, 0.12);
    const p = this.spot(q, 5), dir = p.clone().add(new THREE.Vector3(Math.sin(q.yaw), 0, Math.cos(q.yaw)));
    this.body(0.04, () => {
      this.show('icelotus', p, dir, a.radius, a.first + a.burst + 0.36, q.c); this.ctx.sound('stealth', p, 0.9); vfx.ring(p.x, p.y + 0.05, p.z, a.radius, q.c, a.first);
      this.free(a.first, () => { vfx.sparks(p.clone().setY(p.y + 0.6), q.c, 22, 6); this.ctx.sound('block', p, 0.7); cam.shake(0.16); this.burst(q, p.x, p.z, a.radius, 0, 0.04, { knockback: 0.4 }); });
      this.free(a.first + a.burst, () => { this.show('icepetals', p, dir, a.wide, 0.5, q.c); this.quake(p, a.wide, q.c, 0.28, 12); vfx.sparks(p.clone().setY(p.y + 0.7), q.c, 34, 9); this.ctx.sound('swordFall', p, 1); this.burst(q, p.x, p.z, a.wide, 1, 0.06, { knockback: 3 }); });
    });
    this.body(a.first, () => this.unglow());
  }
  private vi(q: Cast): void {
    const a = HERO_ARTS.vi, { vfx, cam } = this.ctx;
    this.pose(q, a.range, 'summon', 0.72, a.first, 0.2);
    const p = this.spot(q, 5), s = Math.sin(q.yaw), c = Math.cos(q.yaw);
    this.body(0.05, () => { this.show('dipper', p, p.clone().add(new THREE.Vector3(s, 0, c)), a.size, a.first + a.gap * 6 + a.fall + 0.25, q.c); this.ctx.sound('summon', undefined, 0.5); });
    this.release(a.first, 7, a.gap, (i) => {
      const [dx, dz] = DIPPER[i];
      const x = p.x + (dx * c + dz * s) * a.size, z = p.z + (dz * c - dx * s) * a.size, to = this.at(x, z, 0.35), from = new THREE.Vector3(x - s * 2.6 + (i % 2 ? 1 : -1) * 0.8, to.y + 9, z - c * 2.6);
      this.show('star', from, to, 0.92, a.fall, q.c);
      this.free(a.fall, () => { vfx.ring(x, to.y - 0.3, z, a.radius * 0.8, q.c, 0.35); vfx.sparks(to, q.c, 12, 6); vfx.dust(x, to.y - 0.3, z, 4, 1, DUSTY, 0.3); this.ctx.sound('swordFall', to, 0.75); cam.shake(0.1); this.burst(q, x, z, a.radius, i, i === 6 ? 0.05 : 0.015, { knockback: 0.4 }); });
    });
  }
  private thu(q: Cast): void {
    const a = HERO_ARTS.thu, { vfx, cam } = this.ctx;
    this.pose(q, a.range, 'skyPalm', a.first + 0.2, a.first * 0.75, a.first * 0.25);
    const p = this.spot(q, 5);
    this.body(0.04, () => {
      this.show('glyph', p, p.clone().add(new THREE.Vector3(Math.sin(q.yaw), 0, Math.cos(q.yaw))), a.radius / 1.44, a.first / 0.6, q.c); this.ctx.sound('upgrade', p, 0.5);
      this.free(a.first - 0.02, () => { this.quake(p, a.radius, q.c, 0.55, 26); vfx.ring(p.x, p.y + 0.06, p.z, a.radius * 0.55, q.c, 0.5); vfx.sparks(p.clone().setY(p.y + 0.3), q.c, 30, 9); this.ctx.sound('slam', p, 1.1); this.ctx.sound('gong', p, 0.35); cam.kick(6); this.burst(q, p.x, p.z, a.radius, 0, 0.11, { posture: 46, knockback: 1 }); });
    });
    this.body(a.first * 0.7, () => this.unglow());
  }
  private duoc(q: Cast): void {
    const a = HERO_ARTS.duoc, { player, vfx } = this.ctx, p = player.pos.clone();
    this.pose(q, 6, 'seal', 0.6, a.first, 0.14);
    this.body(0.06, () => { this.show('garden', p, this.from(q.yaw, 1, 0), a.radius * 0.95, a.first + a.gap * (a.hits.length - 1) + 0.36, q.c); this.ctx.sound('upgrade', undefined, 0.4); });
    this.release(a.first, a.hits.length, a.gap, (i) => {
      vfx.ring(p.x, p.y + 0.06, p.z, a.radius, DIM.copy(JADE).multiplyScalar(0.4), 0.5); this.ctx.sound('pickup', p, 0.5, i);
      for (let k = 0; k < 12; k++) { const w = (k / 12) * TAU + i, r = a.radius * (0.55 + 0.4 * ((k * 7) % 5) / 5); vfx.particle(p.x + Math.cos(w) * r, p.y + 0.3, p.z + Math.sin(w) * r, Math.cos(w) * 0.6, 1.5, Math.sin(w) * 0.6, k % 2 ? q.c : JADE, 0.09, 0.8, 0.5, 1, true, 1); }
      if (player.alive && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < a.radius) { player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * a.heal)); vfx.aura(player.pos, JADE, 10, 1, true); }
      this.burst(q, p.x, p.z, a.radius, i, 0.03, { knockback: 1 });
    });
  }
  private moc(q: Cast): void {
    const a = HERO_ARTS.moc, { vfx, cam } = this.ctx, last = a.hits.length - 1;
    this.pose(q, a.range, 'slam', 0.6, a.first, 0.12);
    const p = this.spot(q, 5);
    this.body(a.first * 0.45, () => { this.show('roots', p, p.clone().add(new THREE.Vector3(Math.sin(q.yaw), 0, Math.cos(q.yaw))), a.radius * 0.92, a.first * 0.55 + a.gap * last + 0.34, q.c); vfx.dust(p.x, p.y, p.z, 16, a.radius, DUSTY, 0.45); this.ctx.sound('slam', p, 0.6); });
    this.release(a.first, last + 1, a.gap, (i) => {
      cam.shake(0.14); vfx.dust(p.x, p.y, p.z, 7, a.radius * 0.8, DUSTY, 0.32); this.ctx.sound('block', p, 0.35);
      for (const e of this.burst(q, p.x, p.z, a.radius, i, i === last ? 0.05 : 0.02, { knockback: 0 })) {
        vfx.sparks(e.center(new THREE.Vector3()), JADE, 5, 3);
        if (!this.loose(e)) continue;
        const b = this.binds.find((x) => x.e === e);
        if (b) b.left = a.gap + 0.12; else this.binds.push({ e, x: e.pos.x, z: e.pos.z, left: a.gap + 0.12 });
      }
    });
  }
  // ───────────── Song nhận ─────────────
  private lien(q: Cast): void {
    const a = HERO_ARTS.lien, { player, vfx, cam } = this.ctx, seen = new Set<Actor>(), beds: V3[] = [];
    this.pose(q, 6, 'spin', a.first + a.gap * a.steps + 0.24, a.first, a.gap * a.steps);
    const near = q.foe ? player.distTo(q.foe.pos) - q.foe.radius - 0.7 : a.stride * a.steps, dist = Math.max(0.3, Math.min(a.stride * a.steps, near));
    this.arms.go({ time: a.first + a.gap * a.steps, dist, yaw: q.yaw, color: q.c });
    for (let i = 0; i < a.steps; i++) this.body(a.first + a.gap * i - 0.12, () => {
      const p = this.at(player.pos.x, player.pos.z), d = Math.sin(q.yaw), c = Math.cos(q.yaw), f = this.at(p.x + d * 0.7, p.z + c * 0.7);
      beds.push(f); this.show('firelotus', f, f.clone().add(new THREE.Vector3(d, 0, c)), a.radius * (0.72 + i * 0.14), 0.4 + a.burn * a.ticks - a.gap * i, q.c);
      this.ctx.sound('slash', undefined, 0.8, i); this.ctx.sound('wave', undefined, 0.35);
      this.body(0.12, () => { vfx.sparks(f.clone().setY(f.y + 0.6), q.c, 14, 6); this.burst(q, f.x, f.z, a.radius, 0, 0.04, { knockback: 1 }, seen); if (i === a.steps - 1) { cam.shake(0.2); this.unglow(); } });
    });
    // Sen cháy lại: mỗi nhịp mỗi người chỉ dính một lần dù đứng giữa nhiều bông
    for (let k = 1; k <= a.ticks; k++) this.free(a.first + a.gap * a.steps + a.burn * k - 0.1, () => { const done = new Set<Actor>(); for (const f of beds) { this.burst(q, f.x, f.z, a.radius, k, 0, { knockback: 0 }, done); vfx.particle(f.x, f.y + 0.4, f.z, 0, 1.6, 0, q.c, 0.12, 0.6, 0, 1, true, 1); } });
  }
  private tung(q: Cast): void {
    const a = HERO_ARTS.tung, { vfx, cam, player } = this.ctx;
    this.pose(q, a.range, 'doubleStab', a.first + a.gap * 2 + a.fly + 0.16, a.first + a.fly, 0.1);
    this.ctx.sound('stealth', undefined, 1.2); vfx.ghost(player.rig, q.c, 0.5); vfx.aura(player.pos, q.c, 16, 1, false);
    [Math.PI, -Math.PI * 0.42, Math.PI * 0.42].forEach((o, i) => this.body(a.first + a.gap * i, () => {
      // Ba hướng quanh mục tiêu, nhìn từ sau lưng người chơi thấy đủ cả ba
      const p = this.spot(q, 4), w = q.yaw + o, from = this.at(p.x - Math.sin(w + Math.PI) * a.far, p.z - Math.cos(w + Math.PI) * a.far), to = this.at(p.x + Math.sin(w + Math.PI) * 0.9, p.z + Math.cos(w + Math.PI) * 0.9);
      this.show('shade', from, to, 1.12, a.fly / 0.55, q.c); this.ctx.sound('dash', from, 0.6);
      this.free(a.fly * 0.92, () => {
        const h = p.clone().setY(p.y + 1.05), d = new THREE.Vector3(Math.sin(w), 0, Math.cos(w)).multiplyScalar(1.5);
        this.show('slit', h.clone().add(d), h.clone().sub(d), 0.85, 0.3, q.c); vfx.sparks(h, q.c, 14, 8); this.ctx.sound(i === 2 ? 'slashHeavy' : 'slash', p, 1, i); cam.shake(i === 2 ? 0.3 : 0.14);
        this.burst(q, p.x, p.z, a.radius, i, i === 2 ? 0.08 : 0.03, { knockback: i === 2 ? 3 : 0 });
      });
      if (i === 2) this.unglow();
    }));
  }
  private quyen(q: Cast): void {
    const a = HERO_ARTS.quyen, { player, cam, vfx } = this.ctx, n = a.hits.length - 1, end = a.first + a.gap * (n - 1) + a.last;
    this.pose(q, 5, 'palmRight', end + 0.36, a.first, a.gap, true);
    for (let i = 0; i < n; i++) this.body(a.first + a.gap * i, () => {
      const s = i % 2 ? 0.95 : -0.95, from = this.from(q.yaw, 0.5, 1.2 + (i % 3) * 0.3, s), to = this.from(q.yaw, a.range, 1.15 + (i % 3) * 0.14, s * 0.25);
      player.rig.play(i % 2 ? 'palmLeft' : 'palmRight', 0.015, a.gap * 0.8, 0.02, 0.02); const near = this.nearest(3); if (!near || player.distTo(near.pos) - near.radius > 1.1) player.moveBy(Math.sin(q.yaw) * 0.16, Math.cos(q.yaw) * 0.16);
      this.show('fist', from, to, 1.35, 0.26, q.c); this.ctx.sound('hit', undefined, 0.5, i); cam.shake(0.08);
      for (const e of this.foes()) if (this.low(e) && distToSegment(e.pos.x, e.pos.z, player.pos.x, player.pos.z, to.x, to.z) < a.width * 0.7 + e.radius) this.hit(q, e, i, 0.012, { knockback: 0 });
    });
    this.body(end - 0.16, () => { player.rig.play('roar', 0.16, 0.14, 0.24); this.ctx.sound('roar', undefined, 0.45); });
    this.body(end, () => {
      const p = this.from(q.yaw, 1.7, 0), g = this.at(p.x, p.z);
      this.show('tiger', g, this.from(q.yaw, 3, 0), 1.75, 0.72, q.c); this.quake(g, a.radius, q.c, 0.5, 20); vfx.sparks(g.clone().setY(g.y + 1.2), q.c, 28, 9); this.ctx.sound('slam', undefined, 0.8); cam.kick(7); this.unglow();
      this.burst(q, g.x, g.z, a.radius, n, 0.1, { knockback: 6 });
    });
  }
  private giao(q: Cast): void {
    const a = HERO_ARTS.giao, { player, vfx, cam } = this.ctx, out = new Set<Actor>();
    this.pose(q, 6, 'spin', a.first + a.time + 0.34, a.first, a.time, true);
    this.body(a.first, () => { this.wear('tail', 0.35, a.radius, a.time / 0.7 + 0.1, q); this.ctx.sound('wave', undefined, 0.9); this.ctx.sound('slashHeavy', undefined, 0.6); });
    this.body(a.first + a.time * 0.55, () => { const p = player.pos; this.quake(p.clone(), a.radius, q.c, 0.3); this.unglow(); this.burst(q, p.x, p.z, a.radius, 0, 0.06, { knockback: 1 }); });
    this.body(a.first + a.time, () => {
      cam.kick(5); this.ctx.sound('wave', undefined, 1.1);
      for (const s of [1, -1]) { const w = q.yaw + s * 0.62, len = this.clear(w, a.range), from = this.from(w, 1.1, 0.4), to = this.from(w, len, 0.4); this.show('surge', from, to, a.width * 1.05, a.wave * 1.25, q.c); this.fly(from, to, a.wave, a.width, (e) => { this.hit(q, e, 1, 0.05, { knockback: 8 }); }, { skim: 0.4, seen: out, step: (p) => vfx.dust(p.x, this.y(p.x, p.z), p.z, 2, a.width * 0.8, q.c, 0.2) }); }
    });
  }
  // ───────────── Trường cung ─────────────
  private xa(q: Cast): void {
    const a = HERO_ARTS.xa, { player, vfx, cam } = this.ctx, struck = new Map<Actor, number>();
    this.pose(q, a.range, 'bowShot', a.first + a.gap * 2 + 0.26, a.first, 0.08);
    a.hits.forEach((_, i) => this.body(a.first + a.gap * i, () => {
      if (q.foe?.alive) q.yaw = player.yaw = player.yawTo(q.foe.pos);
      const from = this.from(q.yaw, 0.7, 1.3), len = this.clear(q.yaw, a.range), to = this.from(q.yaw, len, 1.3); if (q.foe?.alive) to.y += ((q.foe.center().y - from.y) * len) / Math.max(1, player.distTo(q.foe.pos));
      const gone = this.show('arrow', from, to, 1.35 + i * 0.6, len / a.speed, q.c), big = i === 2;
      if (i < 2) player.rig.play('bowShot', a.gap * 0.7, 0.05, big ? 0.2 : 0.05, 0.05);
      vfx.ring(from.x, from.y, from.z, 0.5 + i * 0.35, q.c, 0.25); vfx.sparks(from, q.c, 8 + i * 5, 5); this.ctx.sound('bow', undefined, 0.8 + i * 0.2); if (big) { this.ctx.sound('wave', undefined, 0.8); this.unglow(); } cam.kick(2 + i * 2.5);
      // Cùng trúng một người thì mỗi mũi sau nặng hơn; mũi tên dừng lại ở người đầu tiên
      this.fly(from, to, len / a.speed, a.width, (e) => { const n = struck.get(e) ?? 0; struck.set(e, n + 1); gone(); vfx.sparks(e.center(new THREE.Vector3()), q.c, 10 + n * 9, 7); this.hit(q, e, n, 0.03 + n * 0.03); return true; }, { step: (p) => vfx.particle(p.x, p.y, p.z, 0, 0, 0, q.c, 0.06 + i * 0.03, 0.3, 0, 1, true, 1) });
    }));
  }
  private thao(q: Cast): void {
    const a = HERO_ARTS.thao, { player, vfx, cam } = this.ctx, dive = 0.44, spot = this.at(0, 0);
    this.pose(q, a.range, 'summon', 0.62, 0.2, 0.2);
    this.ctx.sound('stealth', undefined, 0.8); this.ctx.sound('bow', undefined, 0.5);
    spot.copy(this.spot(q, 6));
    const swoop = (i: number): void => {
      if (q.foe?.alive && player.distTo(q.foe.pos) < a.range + 4) spot.copy(this.at(q.foe.pos.x, q.foe.pos.z));
      // Lần đầu bổ từ sau lưng, lần sau vòng lại từ bên hông
      const w = i ? q.yaw - 1.15 : q.yaw, from = new THREE.Vector3(spot.x - Math.sin(w) * 6.5, spot.y + 6.4, spot.z - Math.cos(w) * 6.5), to = spot.clone().setY(spot.y + 1.15);
      this.show('hawk', from, to, 1.85, dive / 0.52, q.c); this.ctx.sound('dash', from, 0.7);
      this.free(dive, () => {
        const f = new THREE.Vector3(Math.sin(w), 0, Math.cos(w)); this.show('claw', to.clone().sub(f), to.clone().add(f), 1.35, 0.36, q.c); vfx.sparks(to, q.c, 20, 8); this.quake(spot, a.radius, q.c, i ? 0.3 : 0.2, 8); this.ctx.sound('slashHeavy', spot, 1); cam.shake(0.18);
        for (let k = 0; k < 6; k++) vfx.particle(to.x, to.y + 0.3, to.z, Math.sin(k * 1.9) * 2, 1.6, Math.cos(k * 1.9) * 2, q.c, 0.11, 0.9, 1.2, 1.5, false, 1);
        this.burst(q, spot.x, spot.z, a.radius, i, i ? 0.07 : 0.05);
      });
    };
    this.body(Math.max(0.01, a.first - dive), () => { swoop(0); this.free(a.again, () => swoop(1)); });
    this.body(a.first * 0.7, () => this.unglow());
  }
  // ───────────── Phi đao ─────────────
  private quat(q: Cast): void {
    const a = HERO_ARTS.quat, { player, vfx, cam } = this.ctx, back = new Set<Actor>();
    this.pose(q, a.range + 3, 'sweep', a.first + 0.34, a.first, 0.12);
    this.body(a.first, () => {
      const far = Math.min(this.clear(q.yaw, a.range), q.foe?.alive ? Math.max(3, player.distTo(q.foe.pos)) : a.range), start = this.from(q.yaw, 0.7, 1.15), end = this.from(q.yaw, far, 1.05); end.y = this.y(end.x, end.z) + 1.05;
      this.show('fan', start, end, 1.7, a.out + a.stay + a.back, q.c); this.unglow(); this.ctx.sound('slash', undefined, 1); this.ctx.sound('dash', undefined, 0.5); cam.kick(3);
      const petals = (p: V3): void => { vfx.particle(p.x, p.y, p.z, Math.sin(p.x * 9) * 1.5, 0.8, Math.cos(p.z * 9) * 1.5, q.c, 0.075, 0.7, 0.8, 1, false, 1); };
      this.fly(start, end, a.out, a.width, (e) => { this.hit(q, e, 0, 0.03, { knockback: 0.4 }); }, { step: petals });
      for (let i = 0; i < 3; i++) this.free(a.out + (a.stay * (i + 0.6)) / 3, () => { vfx.ring(end.x, end.y - 0.2, end.z, a.width * 1.35, q.c, 0.25); for (let k = 0; k < 5; k++) petals(end); this.ctx.sound('slash', end, 0.6, i); this.burst(q, end.x, end.z, a.width * 1.15, i + 1, 0.012, { knockback: 0 }); });
      this.free(a.out + a.stay, () => { const home = player.center(new THREE.Vector3()); this.arms.dropKnife(end); this.fly(end.clone(), home, a.back, a.width, (e) => { this.hit(q, e, 4, 0.04, { knockback: -1 }); }, { seen: back, step: (p) => { player.center(home); petals(p); }, end: () => { if (player.alive) { this.ctx.sound('block', undefined, 0.45); vfx.sparks(home, q.c, 8, 3); } } }); });
    });
  }
  private ly(q: Cast): void {
    const a = HERO_ARTS.ly, { player, vfx } = this.ctx;
    this.pose(q, a.range, 'waveCast', a.first + 0.32, a.first, 0.1);
    this.body(a.first, () => {
      this.unglow(); this.ctx.sound('wave', undefined, 0.6);
      const met = new Map<Actor, number>(), often = (x: Actor): number => met.get(x) ?? 0;
      const hop = (i: number, from: V3, e: Actor | null, prev: Actor | null): void => {
        if (e) met.set(e, often(e) + 1);
        const to = e ? e.center(new THREE.Vector3()) : this.from(q.yaw, 5, 0.5);
        // Còn mỗi một địch thì cầu tưng tại chỗ, nhích qua lại cho dễ thấy
        if (e && e === prev) { to.x += i % 2 ? 0.35 : -0.35; to.y += 0.35; }
        this.show('foxball', from, to, 0.88, a.hop, q.c);
        this.free(a.hop, () => {
          vfx.sparks(to, q.c, 14, 6); vfx.ring(to.x, to.y - 0.3, to.z, 0.9, q.c, 0.25); this.ctx.sound('hit', to, 0.5, i); this.ctx.sound('pickup', to, 0.3, i);
          const here = !!e?.alive && e.center(new THREE.Vector3()).distanceTo(to) < (e.remote ? 0.9 : 1.6) + e.radius;
          if (here) this.hit(q, e, i, 0.02, { knockback: 0.5 });
          // Người thật nhảy khỏi chỗ cầu rơi thì cầu mất dấu
          const next = e && (here || !e.remote) && i + 1 < a.hits.length ? this.foes().filter((x) => x !== e && x.stealth < 0.7 && x.distTo(to) < a.jump).sort((x, y) => often(x) - often(y) || x.distTo(to) - y.distTo(to))[0] ?? (e.alive ? e : null) : null;
          if (next) hop(i + 1, to, next, e); else this.arms.dropKnife(to);
        });
      };
      hop(0, this.from(q.yaw, 0.6, 1.2), q.foe?.alive ? q.foe : null, null);
    });
    player.rig.setGlow(3);
  }
  private yen(q: Cast): void {
    const a = HERO_ARTS.yen, { player, vfx, cam } = this.ctx;
    this.pose(q, a.range, 'sweep', a.first + 0.36, a.first, 0.14);
    this.body(a.first, () => {
      const p = this.spot(q, 5), s = Math.sin(q.yaw), c = Math.cos(q.yaw), from = this.from(q.yaw, 0.6, 1.4);
      this.unglow(); this.ctx.sound('slash', undefined, 0.9); this.ctx.sound('dash', undefined, 0.4);
      // Nổ lần lượt từ trái sang phải, viên giữa rơi ngay chân mục tiêu
      [-2, -1, 0, 1, 2].forEach((k, i) => {
        const x = p.x + c * k * a.spread - s * Math.abs(k) * 0.35, z = p.z - s * k * a.spread - c * Math.abs(k) * 0.35, to = this.at(x, z), dur = a.fuse + a.gap * i;
        this.show('bomb', from, to, 0.85, dur, q.c); this.free(a.fly, () => this.ctx.sound('land', to, 0.4));
        this.free(dur, () => { this.show('boom', to, to, a.radius * 0.92, 0.55, q.c); vfx.ring(x, to.y + 0.05, z, a.radius, q.c, 0.35); vfx.sparks(to.clone().setY(to.y + 0.5), GOLD, 14, 9); vfx.dust(x, to.y, z, 6, 1.4, DUSTY, 0.45); vfx.flashLight(x, to.y + 0.8, z, q.c, 22); this.ctx.sound('slam', to, 0.7); cam.shake(0.2); this.bang(q, x, z, a.radius); if (i === 2) this.arms.dropKnife(to); });
      });
    });
    player.rig.setGlow(3);
  }
  /** Pháo nổ: mỗi người ăn tối đa ba viên. */
  private bang(q: Cast, x: number, z: number, r: number): void { for (const e of this.foes()) { if (!this.low(e) || Math.hypot(e.pos.x - x, e.pos.z - z) >= r + e.radius) continue; const s = q.sent.get(e), n = s?.n ?? 0; if (!e.remote) { if (n >= q.a.hits.length) continue; q.sent.set(e, { n: n + 1, at: this.clock }); } this.hit(q, e, Math.min(n, q.a.hits.length - 1), 0.03, { knockback: 1.5 }); } }

  private nearest(range: number): Enemy | null { return this.kit.targets(range)[0] ?? null; }
  private pick(q: Cast, range: number): Actor | null { return q.foe?.alive ? q.foe : this.nearest(range); }

  // ───────────── Mỗi nhịp ─────────────
  update(dt: number): void {
    this.clock += dt;
    const { player } = this.ctx;
    if (this.stance && (this.stance.left -= dt) <= 0) { const q = this.stance.q; this.stance = null; if (player.alive) this.sweep(q, false); }
    if (this.walk) { const w = this.walk; if ((w.left -= dt) <= 0 || player.state !== 'cast') this.walk = null; else if (player.wish.lengthSq() > 0.01) { player.moveBy(player.wish.x * w.speed * dt, player.wish.y * w.speed * dt); player.yaw = Math.atan2(player.wish.x, player.wish.y); } }
    for (let i = this.binds.length - 1; i >= 0; i--) { const b = this.binds[i]; if ((b.left -= dt) <= 0 || !this.loose(b.e)) { this.binds.splice(i, 1); continue; } b.e.moveBy(b.x - b.e.pos.x, b.z - b.e.pos.z); b.e.push.set(0, 0, 0); }
    this.tickFlights(dt); this.tickSwells(dt); this.tickChasers(dt);
  }
  private tickFlights(dt: number): void {
    for (const f of [...this.flights]) {
      if (f.wait > 0) { f.wait -= dt; continue; }
      const x = f.p.x, z = f.p.z;
      f.t += dt; const k = clamp01(f.t / f.dur); f.p.lerpVectors(f.a, f.b, k); if (f.skim !== null) f.p.y = this.ctx.spells.forms.skim(f.a, f.p.x, f.p.z, f.skim); f.step?.(f.p);
      let stop = false;
      for (const e of this.foes()) {
        if (f.seen.has(e) || Math.abs(e.pos.y + 0.9 - f.p.y) > 1.7 || distToSegment(e.pos.x, e.pos.z, x, z, f.p.x, f.p.z) > f.width + e.radius) continue;
        f.seen.add(e);
        if (f.hit(e)) { stop = true; break; }
      }
      if (stop || k >= 1) { const i = this.flights.indexOf(f); if (i >= 0) this.flights.splice(i, 1); if (!stop) f.end?.(f.p); }
    }
  }
  private tickSwells(dt: number): void {
    for (const s of [...this.swells]) {
      s.t += dt; const k = clamp01(s.t / s.dur), r = s.range * (0.2 + 0.8 * k);
      for (const e of this.foes()) { const d = Math.hypot(e.pos.x - s.x, e.pos.z - s.z); if (s.seen.has(e) || !this.low(e) || d > r + e.radius || (d > 1.2 && Math.abs(wrapAngle(Math.atan2(e.pos.x - s.x, e.pos.z - s.z) - s.yaw)) > s.half + e.radius / d)) continue; s.seen.add(e); s.hit(e); }
      if (k >= 1) { const i = this.swells.indexOf(s); if (i >= 0) this.swells.splice(i, 1); }
    }
  }
  private tickChasers(dt: number): void {
    const { vfx, collision } = this.ctx, aim = new THREE.Vector3(), side = new THREE.Vector3();
    for (const s of [...this.chasers]) {
      s.t += dt;
      if (s.wait > 0) { s.wait -= dt; aim.copy(s.pos); s.orbit?.(s.t, s.pos); s.vel.subVectors(s.pos, aim); s.body.set(s.pos, s.vel, s.t); if (s.wait <= 0) s.go?.(); continue; }
      s.life -= dt;
      if (s.e && !s.e.alive) s.e = this.nearest(s.range);
      if (s.e) { const v = s.vel.length(); s.vel.lerp(s.e.center(aim).sub(s.pos).normalize().multiplyScalar(v), 1 - Math.exp(-s.turn * dt)); if (s.vel.lengthSq() > 0.01) s.vel.setLength(v); }
      // Say rượu: chao qua chao lại vuông góc đường bay, gần tới nơi thì bớt chao để vẫn trúng
      const d = s.e ? s.pos.distanceTo(s.e.center(aim)) : 9;
      if (s.sway) { side.set(s.vel.z, 0, -s.vel.x).normalize(); s.pos.addScaledVector(side, Math.sin(s.t * 13) * s.sway * Math.min(1, d / 4) * dt); s.pos.y += Math.cos(s.t * 9) * s.sway * 0.35 * Math.min(1, d / 4) * dt; }
      s.pos.addScaledVector(s.vel, dt); s.turn += dt * 6;
      s.body.set(s.pos, s.vel, s.t);
      vfx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0.3, 0, s.q.c, 0.07, 0.4, 0, 1, true, 1.3);
      const near = !!s.e && s.pos.distanceTo(s.e.center(aim)) < s.e.radius + 0.5;
      if (!near && s.life > 0 && s.pos.y > collision.heightAt(s.pos.x, s.pos.z) + 0.05) continue;
      const i = this.chasers.indexOf(s); if (i >= 0) this.chasers.splice(i, 1);
      s.body.end(); vfx.sparks(s.pos, s.q.c, 14, 7);
      if (near && s.e) { this.ctx.sound('hit', s.pos, 0.6, s.i); this.hit(s.q, s.e, s.i, 0.025); }
    }
  }
}
