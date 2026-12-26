import * as THREE from 'three';
import { ART } from '../core/balance';
import { PET, PETS, RELIC, RELICS, type PetId, type RelicId } from '../core/items';
import { TAU } from '../core/math';
import type { StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import { makeBird, makeFox, type Beast } from '../fx/Beasts';
import type { Held } from '../fx/SpellFx';
import type { GameContext } from '../game/context';

const spec = (id: string, damage: number, posture: number, knockback: number, hitStop = 0.03): StrikeSpec => ({ id, kind: 'normal', damage, posture, knockback, hitStop, ranged: true });
const CRANE = spec('crane', ART.crane.damage, ART.crane.posture, ART.crane.knockback, 0.05), FIRE = spec('pet', PET.damage, 5, 0.6, 0), SEAL = spec('relic', RELIC.seal.damage, RELIC.seal.posture, RELIC.seal.knockback, 0.14);
const PALE = new THREE.Color(0.62, 0.92, 1.05), EMBER = new THREE.Color(1.1, 0.42, 0.12), LEAF = new THREE.Color(0.25, 0.95, 0.65), GOLD = new THREE.Color(1.05, 0.72, 0.25), VIOLET = new THREE.Color(0.62, 0.35, 1.1);
const EMPTY = { kinh: 0, tac: 0, an: 0 };

/** Những gì đi theo người chơi: hạc hộ pháp của Tiên đạo, linh thú và pháp bảo. */
export class Companions {
  readonly cooldowns: Record<RelicId, number> = { ...EMPTY };
  private readonly group = new THREE.Group();
  private readonly flock: { b: Beast; on: boolean; hunt: { e: Actor; mul: number } | null }[] = [];
  private flockT = 0;
  private readonly beasts: Record<PetId, Beast>;
  private readonly at = new THREE.Vector3();
  private yaw = 0;
  private petT = 2;
  private mirror: { t: number; dome: Held } | null = null;
  private readonly bound = new Map<Actor, { t: number; slow: number; rune: Held }>();
  private readonly later: { t: number; run: () => void }[] = [];
  private t = 0;
  private readonly p = new THREE.Vector3();

  constructor(private readonly ctx: GameContext, scene: THREE.Object3D) {
    // Dựng sẵn để lần gọi đầu không khựng
    for (let i = 0; i < ART.crane.count; i++) { const b = makeBird('#eafcff', '#8fe4ff'); this.flock.push({ b, on: false, hunt: null }); this.group.add(b.root); }
    this.beasts = { ho: makeFox('#ff8a4a', '#ffe2a0'), loan: makeBird('#2fbf97', '#c8ffe6', 5) };
    this.beasts.ho.root.scale.setScalar(1.15); this.beasts.loan.root.scale.setScalar(0.72);
    for (const id of ['ho', 'loan'] as const) this.group.add(this.beasts[id].root);
    scene.add(this.group);
    this.group.traverse((o) => { if (o.parent === this.group) o.visible = false; });
  }
  /** Hiện hết để dựng sẵn shader, trả về hàm ẩn lại. */
  prewarm(): () => void { const all = [...this.flock.map((f) => f.b), ...Object.values(this.beasts)]; for (const b of all) b.root.visible = true; return () => this.reset(); }
  reset(): void {
    for (const f of this.flock) { f.on = false; f.hunt = null; f.b.root.visible = false; }
    for (const b of Object.values(this.beasts)) b.root.visible = false;
    this.flockT = 0; this.mirror?.dome.end(); this.mirror = null; this.later.length = 0;
    for (const b of this.bound.values()) b.rune.end();
    this.bound.clear();
    Object.assign(this.cooldowns, EMPTY);
    this.at.copy(this.ctx.player.pos); this.petT = 2;
  }
  get cranes(): number { return this.flock.filter((f) => f.on && !f.hunt).length; }
  get guarded(): boolean { return this.mirror !== null || this.cranes > 0; }
  slowOf(e: Actor): number { return this.bound.get(e)?.slow ?? 1; }

  summonCranes(): void { this.flockT = ART.crane.time; for (const f of this.flock) { f.on = true; f.hunt = null; } }
  /** Có gì chặn thay đòn này không. src: kẻ vừa đánh. */
  block(src: Actor | null): boolean {
    const { spells, vfx, player } = this.ctx;
    if (this.mirror) {
      this.mirror.dome.end(); this.mirror = null;
      spells.dome(player.pos.x, player.pos.y + player.liftY + 0.9, player.pos.z, 1.7, GOLD, 0.5); vfx.sparks(player.center(), GOLD, 30, 9); this.ctx.sound('parry');
      return true;
    }
    const f = this.flock.find((x) => x.on && !x.hunt);
    if (!f) return false;
    vfx.sparks(player.center(), PALE, 22, 7); this.ctx.sound('block');
    if (src?.alive) f.hunt = { e: src, mul: ART.crane.damage * player.powerOf('crane') }; else { f.on = false; f.b.root.visible = false; }
    return true;
  }

  /** Dùng pháp bảo ở ô thứ i. */
  use(i: number): boolean {
    const { player, events } = this.ctx, id = player.hold.held[i], fail = (text: string): boolean => { events.emit('notice', { text, tone: 'warn' }); this.ctx.sound('deny'); return false; };
    if (this.ctx.duel) return false;
    if (!id) return fail('Ô pháp bảo trống, vào bảng tu luyện (C) để chọn');
    const d = RELICS[id];
    if (this.cooldowns[id] > 0 || !player.alive) return false;
    if (player.mp < d.mp * player.costMul) return fail('Nội lực không đủ');
    const foe = id === 'kinh' ? null : this.nearest(id === 'tac' ? 14 : 15);
    if (id === 'tac' && !foe) return fail('Không có mục tiêu trong tầm');
    player.mp -= d.mp * player.costMul;
    this.cooldowns[id] = d.cooldown * player.cooldownMul;
    events.emit('skill', { id: 'execute', name: d.name });
    if (id === 'kinh') this.raiseMirror(); else if (id === 'tac') this.bind(foe as Enemy); else this.dropSeal(foe);
    return true;
  }
  private nearest(range: number): Enemy | null {
    const { enemies, player, lockTarget } = this.ctx;
    if (lockTarget?.alive && player.distTo(lockTarget.pos) < range) return lockTarget;
    let best: Enemy | null = null, d = range;
    for (const e of enemies) if (e.alive && !e.remote && player.distTo(e.pos) < d) { d = player.distTo(e.pos); best = e; }
    return best;
  }
  private raiseMirror(): void {
    const { player, spells, vfx } = this.ctx;
    this.mirror?.dome.end();
    this.mirror = { t: RELIC.mirror, dome: spells.dome(player.pos.x, player.pos.y + 0.9, player.pos.z, 1.35, GOLD) };
    spells.sigil(player.center(new THREE.Vector3()).add(this.p.set(Math.sin(player.yaw) * 0.9, 0.2, Math.cos(player.yaw) * 0.9)), player.yaw, 0.9, GOLD, 0.8);
    vfx.ring(player.pos.x, player.pos.y, player.pos.z, 2.2, GOLD, 0.5); this.ctx.sound('summon', undefined, 0.6);
  }
  private bind(e: Enemy): void {
    const { player, spells, vfx, collision } = this.ctx, boss = e.def.boss === true;
    this.bound.get(e)?.rune.end();
    this.bound.set(e, { t: boss ? RELIC.bossTime : RELIC.bind, slow: boss ? RELIC.bossSlow : 0.02, rune: spells.rune(e.pos.x, e.pos.z, 1.5, GOLD) });
    for (let i = 0; i < 3; i++) spells.bolt(player.center(new THREE.Vector3()), e.center(new THREE.Vector3()).add(this.p.set((i - 1) * 0.3, i * 0.2, 0)), GOLD, 0.14, 0.4);
    vfx.ring(e.pos.x, collision.heightAt(e.pos.x, e.pos.z), e.pos.z, 1.8, GOLD, 0.4); this.ctx.sound('stealth', e.pos, 1.2);
  }
  private dropSeal(e: Enemy | null): void {
    const { player, spells, collision, combat, cam, vfx, world } = this.ctx, s = RELIC.seal, x = e ? e.pos.x : player.pos.x + Math.sin(player.yaw) * 5, z = e ? e.pos.z : player.pos.z + Math.cos(player.yaw) * 5, y = collision.heightAt(x, z);
    spells.rune(x, z, s.radius, VIOLET, s.delay + 0.5); spells.sigil(this.p.set(x, y + 6, z).clone(), player.yaw, 1.8, VIOLET, s.delay); this.ctx.sound('gong', undefined, 0.6); cam.pull(1.35, s.delay + 0.4);
    this.later.push({ t: s.delay, run: () => {
      combat.shockwave(x, z, s.radius, VIOLET, 0.9); spells.pillar(x, y, z, s.radius * 0.75, 7, VIOLET, 0.5); vfx.dust(x, y, z, 34, 6, STONE, 0.7); this.ctx.sound('slam'); world.flash(0.2); cam.shake(0.7);
      combat.blast(player, x, z, s.radius, SEAL, s.damage * player.skillPower);
    } });
  }

  update(dt: number): void {
    const { player, spells, vfx } = this.ctx;
    this.t += dt;
    for (const id of Object.keys(this.cooldowns) as RelicId[]) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const [l] = this.later.splice(i, 1); if (player.alive) l.run(); }
    for (const [e, b] of this.bound) if ((b.t -= dt) <= 0 || !e.alive) { b.rune.end(); this.bound.delete(e); }
    if (this.mirror) { this.mirror.dome.set(player.pos.x, player.pos.y + player.liftY + 0.9, player.pos.z); if ((this.mirror.t -= dt) <= 0 || !player.alive) { this.mirror.dome.end(); this.mirror = null; } }
    this.tickFlock(dt, vfx);
    this.tickPet(dt, spells);
  }
  private tickFlock(dt: number, vfx: GameContext['vfx']): void {
    const { player, combat } = this.ctx;
    if (this.flockT > 0 && ((this.flockT -= dt) <= 0 || !player.alive)) for (const f of this.flock) if (!f.hunt) f.on = false;
    this.flock.forEach((f, i) => {
      const r = f.b.root;
      if (!f.on) { r.visible = false; return; }
      if (f.hunt) {
        const to = f.hunt.e.center(this.p), d = to.distanceTo(r.position), k = Math.min(1, (ART.crane.speed * dt) / Math.max(0.01, d));
        r.rotation.y = Math.atan2(to.x - r.position.x, to.z - r.position.z);
        r.position.lerp(to, k);
        vfx.particle(r.position.x, r.position.y, r.position.z, 0, 0.2, 0, PALE, 0.07, 0.4, 0, 1, true, 1.4);
        if (k >= 1 || d < 0.7 || !f.hunt.e.alive) { const h = f.hunt; f.hunt = null; f.on = false; r.visible = false; vfx.sparks(r.position, PALE, 26, 9); vfx.impact(r.position, PALE, 1.8, this.ctx.engine.camera, 0.22); if (h.e.alive) combat.strike(player, h.e, CRANE, h.mul, r.position.clone()); }
      } else {
        const a = this.t * 1.5 + (i / this.flock.length) * TAU;
        this.p.set(player.pos.x + Math.cos(a) * 1.5, player.pos.y + player.liftY + 1.75 + Math.sin(this.t * 2 + i * 2) * 0.16, player.pos.z + Math.sin(a) * 1.5);
        if (r.visible) r.position.lerp(this.p, 1 - Math.exp(-9 * dt)); else r.position.copy(this.p);
        r.rotation.y = -a;
      }
      r.scale.setScalar(0.62); r.visible = true;
      f.b.pose(this.t + i, f.hunt ? 1 : 0.2);
    });
  }
  private tickPet(dt: number, spells: GameContext['spells']): void {
    const { player, collision, vfx } = this.ctx, id = this.ctx.duel ? null : player.hold.pet;
    for (const k of ['ho', 'loan'] as const) if (k !== id) this.beasts[k].root.visible = false;
    if (!id || !player.alive) { if (id) this.beasts[id].root.visible = false; return; }
    const b = this.beasts[id], lv = player.hold.pets[id] ?? 1, side = 1.25;
    // Đứng chếch sau vai, xa quá thì hiện lại cạnh chủ
    this.p.set(player.pos.x + Math.cos(player.yaw) * side - Math.sin(player.yaw) * 0.7, 0, player.pos.z - Math.sin(player.yaw) * side - Math.cos(player.yaw) * 0.7);
    const dx = this.p.x - this.at.x, dz = this.p.z - this.at.z, d = Math.hypot(dx, dz), far = d > 12 || !b.root.visible, step = d < 0.25 ? 0 : 1 - Math.exp(-3.4 * dt);
    if (far) this.at.set(this.p.x, 0, this.p.z); else { this.at.x += dx * step; this.at.z += dz * step; }
    const speed = far ? 0 : (d * step) / Math.max(dt, 1e-4), foe = this.nearest(PETS.ho.every * 4), want = speed > 0.4 ? Math.atan2(dx, dz) : foe ? Math.atan2(foe.pos.x - this.at.x, foe.pos.z - this.at.z) : player.yaw;
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-8 * dt));
    this.at.y = Math.max(collision.heightAt(this.at.x, this.at.z), id === 'loan' ? player.pos.y : -1e9) + (id === 'loan' ? 1.65 + Math.sin(this.t * 2) * 0.12 : 0) + player.liftY;
    b.root.position.copy(this.at); b.root.rotation.y = this.yaw; b.root.visible = true;
    b.pose(this.t, Math.min(1, speed / 4));
    if ((this.petT -= dt) > 0) return;
    if (id === 'ho') {
      if (!foe || !foe.alerted) { this.petT = 0.4; return; }
      this.petT = PETS.ho.every;
      const from = new THREE.Vector3(this.at.x, this.at.y + 0.6, this.at.z), to = foe.center(new THREE.Vector3()), dmg = PET.damage * (1 + PET.grow * (lv - 1)) * player.skillPower;
      spells.launch(-1, from, to, 0.28, EMBER, (q) => { vfx.sparks(q, EMBER, 20, 6); vfx.impact(q, EMBER, 1.5, this.ctx.engine.camera, 0.2); if (foe.alive) this.ctx.combat.strike(player, foe, FIRE, dmg, q, 'hoa'); }, 0, 0.4);
      vfx.aura(this.at, EMBER, 12, 0.6, true); this.ctx.sound('stealth', this.at, 0.5);
    } else {
      if (player.hp >= player.maxHp - 1) { this.petT = 0.5; return; }
      this.petT = PETS.loan.every;
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * (PET.heal + PET.healGrow * (lv - 1)));
      vfx.aura(player.pos, LEAF, 26, 1.4, true); vfx.ring(player.pos.x, player.pos.y, player.pos.z, 1.8, LEAF, 0.6); this.ctx.sound('stealth', this.at, 0.4);
    }
  }
}
const STONE = new THREE.Color(0.42, 0.4, 0.4);
