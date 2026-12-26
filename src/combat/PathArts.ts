import * as THREE from 'three';
import { ELEMENTS, FINISH, PATH_ART } from '../core/balance';
import { distToSegment, TAU, wrapAngle } from '../core/math';
import type { PathId } from '../core/build';
import type { ClipName, Element, PathArtId, StrikeSpec } from '../core/types';
import type { Enemy } from '../entities/EnemyFactory';
import type { GameContext } from '../game/context';

/** Đồ nghề mượn của ArtSystem. */
export interface ArtKit {
  after(t: number, run: () => void, breaks?: boolean): void;
  targets(range: number): Enemy[];
  spot(range: number, ahead: number): { x: number; z: number; e: Enemy | null };
  cast(clip: ClipName, time: number, armor?: boolean): void;
  strikeAt(x: number, z: number, radius: number, s: StrikeSpec | null, mul: number, c: THREE.Color, loud: number): void;
  /** Đốm linh khí tự đuổi theo địch. */
  wisp(pos: THREE.Vector3, vel: THREE.Vector3, target: Enemy | null, life: number, wait: number, spec: StrikeSpec, mul: number, c: THREE.Color, beast?: 'fox' | 'bird'): void;
  chillFor(e: Enemy): void;
  hot(e: Element): THREE.Color;
}
const spec = (id: PathArtId, hitStop = 0, more: Partial<StrikeSpec> = {}): StrikeSpec => { const a = PATH_ART[id]; return { id, kind: 'normal', damage: a.damage, posture: a.posture, knockback: a.knockback, hitStop, ranged: true, ...more }; };
const S = {
  shadowcut: spec('shadowcut', 0.03), severance: spec('severance', 0.05), swordtomb: spec('swordtomb', 0.03), starfall: spec('starfall', 0.09), bloodblade: spec('bloodblade', 0.03, { leech: PATH_ART.bloodblade.leech }),
  tigerfist: spec('tigerfist', 0.13), quake: spec('quake', 0.05), goldbell: spec('goldbell', 0.02), elephant: spec('elephant', 0.1), bloodburst: spec('bloodburst', 0.14),
  firelotus: spec('firelotus', 0.02, { element: 'hoa' }), icelance: spec('icelance', 0.03, { element: 'thuy' }), stormcage: spec('stormcage', 0.02), hellfire: spec('hellfire', 0, { element: 'hoa' }),
  foxswarm: spec('foxswarm', 0.02), revival: spec('revival'), azuredragon: spec('azuredragon', 0.04), phoenix: spec('phoenix', 0.02), finale: { ...spec('phoenix', 0.12), posture: 34, knockback: 6 }, corpsebomb: spec('corpsebomb', 0.06),
  skywheel: spec('skywheel', 0.02), flashcut: spec('flashcut', 0.05), swordtide: spec('swordtide', 0.03), lionroar: spec('lionroar', 0.08), skyfall: spec('skyfall', 0.12), fistrain: spec('fistrain', 0.015), lastfist: spec('fistrain', 0.11, { posture: 26, knockback: 8 }),
  chainbolt: spec('chainbolt', 0.02), tornado: spec('tornado', 0), meteors: spec('meteors', 0.03, { element: 'hoa' }), thornbind: spec('thornbind', 0.01), moonwell: spec('moonwell', 0), beasttide: spec('beasttide', 0.04),
  finish: { id: 'finish', kind: 'normal', damage: FINISH.damage, posture: FINISH.posture, knockback: 1.5, hitStop: 0.03, ranged: true } as StrikeSpec,
};
const SEALS = Object.fromEntries(ELEMENTS.map((e) => [e, spec('fiveseal', 0.04, { element: e })])) as Record<Element, StrikeSpec>;
const GOLD = new THREE.Color(1.05, 0.58, 0.11), PALE = new THREE.Color(0.55, 0.9, 1.1), BLOOD = new THREE.Color(1, 0.08, 0.1), SOUL = new THREE.Color(0.75, 0.12, 0.42), DUSTY = new THREE.Color(0.4, 0.42, 0.36);
const FLAME = new THREE.Color(1.05, 0.34, 0.07), ICE = new THREE.Color(0.36, 0.78, 1.1), STORM = new THREE.Color(0.42, 0.42, 1.2), JADE = new THREE.Color(0.24, 0.95, 0.62), HELL = new THREE.Color(0.52, 0.12, 1), PHOENIX = new THREE.Color(1.1, 0.46, 0.12), STEEL = new THREE.Color(0.66, 0.86, 0.95);
/** Vòng lớn sát người thì dùng màu trầm, màu sáng sẽ cháy trắng cả màn hình. */
const WIND = new THREE.Color(0.42, 0.62, 0.68), MOON = new THREE.Color(0.5, 0.72, 1.05), MOON_LOW = new THREE.Color(0.1, 0.2, 0.4);
const STEEL_LOW = new THREE.Color(0.16, 0.3, 0.38), JADE_LOW = new THREE.Color(0.05, 0.36, 0.22), GOLD_LOW = new THREE.Color(0.42, 0.2, 0.03);

/** Bí kỹ riêng của bốn đường tu. Chỉ dùng hiệu ứng có hạn giờ để người khác trong đội cũng nhìn thấy đúng như mình. */
export class PathArts {
  private readonly q = new THREE.Vector3();
  constructor(private readonly ctx: GameContext, private readonly kit: ArtKit) {}
  run(id: PathArtId): void { this[id](); }

  private mul(id: PathArtId): number { return PATH_ART[id].damage * this.ctx.player.powerOf(id); }
  private count(id: PathArtId): number { return PATH_ART[id].count + this.ctx.player.extraOf(id); }
  private y(x: number, z: number): number { return this.ctx.collision.heightAt(x, z); }
  private at(x: number, z: number, up = 0): THREE.Vector3 { return new THREE.Vector3(x, this.y(x, z) + up, z); }
  private ahead(d: number): THREE.Vector3 { const { pos, yaw } = this.ctx.player; return this.at(pos.x + Math.sin(yaw) * d, pos.z + Math.cos(yaw) * d); }
  /** Hiến máu, luôn chừa lại ít nhất 1. */
  private pay(part: number): void { const { player, vfx } = this.ctx; player.hp = Math.max(1, player.hp - Math.round(player.maxHp * part)); vfx.aura(player.pos, BLOOD, 24, 1.6, true); vfx.sparks(player.center(), BLOOD, 18, 5, 0.06); }
  private crescent(yaw: number, a: { speed: number; life: number }, radius: number, s: StrikeSpec, mul: number, c: THREE.Color): void {
    const { player } = this.ctx, from = new THREE.Vector3(player.pos.x + Math.sin(yaw) * 0.8, player.pos.y + 1.05, player.pos.z + Math.cos(yaw) * 0.8);
    this.ctx.projectiles.fire({ type: 'crescent', src: player, from, yaw, speed: a.speed, life: a.life, radius, spec: s, mul, color: c });
    this.ctx.vfx.sparks(from, c, 10, 6);
    this.ctx.sound('wave', undefined, 0.8);
  }

  // ───────────── Kiếm Tu ─────────────
  private shadowcut(): void {
    const { player, vfx, spells, combat, cam, engine } = this.ctx, a = PATH_ART.shadowcut, n = this.count('shadowcut'), m = this.mul('shadowcut'), c = this.kit.hot(player.element);
    const at = this.kit.spot(a.range, 3), total = 0.12 + n * a.interval;
    this.kit.cast('spin', total + 0.25, true);
    player.invuln = Math.max(player.invuln, total);
    vfx.ghost(player.rig, c, 0.6);
    // Lướt sát mục tiêu trong vài nhịp, vẫn đi qua va chạm
    const gap = Math.max(0, Math.hypot(at.x - player.pos.x, at.z - player.pos.z) - 1.5), dir = Math.atan2(at.x - player.pos.x, at.z - player.pos.z);
    for (let i = 0; i < 5; i++) this.kit.after(i * 0.022, () => { player.moveBy((Math.sin(dir) * gap) / 5, (Math.cos(dir) * gap) / 5); vfx.ghost(player.rig, c, 0.4); });
    this.ctx.sound('dash'); cam.kick(5);
    for (let i = 0; i < n; i++) this.kit.after(0.13 + i * a.interval, () => {
      const e = at.e?.alive ? at.e : this.kit.targets(4)[0] ?? null, o = e ? e.center(new THREE.Vector3()) : this.at(at.x, at.z, 1), w = i * 2.4 + 0.6, r = 1.9;
      spells.launch(-1, new THREE.Vector3(o.x + Math.cos(w) * r, o.y + 0.7 - (i % 3) * 0.5, o.z + Math.sin(w) * r), new THREE.Vector3(o.x - Math.cos(w) * r, o.y - 0.5 + (i % 3) * 0.5, o.z - Math.sin(w) * r), 0.1, c, null, 0, 1.05);
      vfx.impact(o, c, 1.5, engine.camera, 0.16); vfx.sparks(o, c, 9, 7);
      this.ctx.sound(i === n - 1 ? 'slashHeavy' : 'slash', undefined, 0.7, i);
      if (e) combat.strike(player, e, S.shadowcut, m, o); else combat.blast(player, at.x, at.z, 1.4, S.shadowcut, m);
    });
  }
  private severance(): void {
    const { player, cam } = this.ctx, a = PATH_ART.severance, c = this.kit.hot(player.element), m = this.mul('severance');
    this.kit.cast('waveCast', 0.72, true);
    player.rig.setGlow(4);
    for (let i = 0; i < this.count('severance'); i++) this.kit.after(0.17 + i * a.interval, () => {
      this.crescent(player.yaw, a, a.radius + a.grow * i, S.severance, m, c);
      this.ctx.spells.sigil(this.at(player.pos.x + Math.sin(player.yaw) * 0.9, player.pos.z + Math.cos(player.yaw) * 0.9, 1.1), player.yaw, 0.8 + 0.3 * i, c, 0.4);
      cam.shake(0.16 + 0.06 * i); cam.kick(3 + i * 2);
      player.rig.setGlow(0);
    }, i === 0);
  }
  private swordtomb(): void {
    const { player, spells, vfx, cam, combat } = this.ctx, a = PATH_ART.swordtomb, m = this.mul('swordtomb'), x = player.pos.x, z = player.pos.z, rings = this.count('swordtomb');
    this.kit.cast('slam', 0.8, true);
    spells.rune(x, z, a.step * rings, STEEL_LOW, 0.6 + rings * a.interval);
    this.ctx.sound('summon', undefined, 0.8); cam.pull(1.3, 1);
    for (let k = 0; k < rings; k++) this.kit.after(0.28 + k * a.interval, () => {
      const r = a.step * (k + 1), n = a.blades + k * 4;
      for (let i = 0; i < n; i++) {
        const w = ((i + k * 0.5) / n) * TAU, p = this.at(x + Math.cos(w) * r, z + Math.sin(w) * r);
        // Mũi kiếm hướng lên: phóng từ lòng đất lên trời
        spells.launch(-1, p.clone().setY(p.y - 1.8), p.clone().setY(p.y + 1.5), 0.15, STEEL, null, (i % 3) * 0.02, 0.9);
        if (i % 2 === 0) vfx.dust(p.x, p.y, p.z, 3, 1.4, DUSTY, 0.3);
      }
      vfx.ring(x, this.y(x, z), z, r + 0.7, STEEL_LOW, 0.4);
      this.ctx.sound('swordFall', undefined, 0.7); cam.shake(0.26);
      for (const e of this.ctx.enemies) if (e.alive && Math.abs(Math.hypot(e.pos.x - x, e.pos.z - z) - r) < a.step * 0.62 + e.radius) combat.strike(player, e, S.swordtomb, m, e.center(new THREE.Vector3()));
    }, k === 0);
  }
  private starfall(): void {
    const { player, spells, vfx, cam, combat, world } = this.ctx, a = PATH_ART.starfall, n = this.count('starfall'), m = this.mul('starfall'), foes = this.kit.targets(a.range), front = this.ahead(6);
    this.kit.cast('summon', 0.75, true);
    spells.sigil(player.center(new THREE.Vector3()).add(this.q.set(0, 4.6, 0)), player.yaw, 2.2, PALE, 1.2);
    vfx.aura(player.pos, PALE, 30, 2, true); this.ctx.sound('summon'); cam.pull(1.45, 1.4);
    for (let i = 0; i < n; i++) this.kit.after(0.34 + i * a.interval, () => {
      const e = foes.length ? foes[i % foes.length] : null, x = e ? e.pos.x : front.x + Math.cos(i * 2.4) * 1.8, z = e ? e.pos.z : front.z + Math.sin(i * 2.4) * 1.8, to = this.at(x, z);
      spells.rune(x, z, a.radius, PALE, 0.75);
      spells.launch(-1, new THREE.Vector3(x - Math.sin(player.yaw) * 5, to.y + 15, z - Math.cos(player.yaw) * 5), to, 0.32, PALE, (p) => {
        combat.shockwave(p.x, p.z, a.radius, PALE, 0.7); spells.pillar(p.x, p.y, p.z, a.radius * 0.5, 9, PALE, 0.5); vfx.sparks(p.clone().setY(p.y + 0.4), PALE, 26, 9);
        this.ctx.sound('swordFall', p, 1.1); world.flash(0.16);
        combat.blast(player, p.x, p.z, a.radius, S.starfall, m);
      }, 0, 4.2);
    }, i === 0);
  }
  private bloodblade(): void {
    const { player, cam } = this.ctx, a = PATH_ART.bloodblade, n = this.count('bloodblade'), m = this.mul('bloodblade');
    this.kit.cast('slash3', 0.6, true);
    this.pay(a.pay); player.rig.setGlow(5);
    this.kit.after(0.2, () => { for (let i = 0; i < n; i++) this.crescent(player.yaw + (i / (n - 1) - 0.5) * a.spread, a, a.radius, S.bloodblade, m, BLOOD); cam.shake(0.35); cam.kick(7); player.rig.setGlow(0); this.ctx.sound('slashHeavy'); }, true);
  }

  // ───────────── Thể Tu ─────────────
  private tigerfist(): void {
    const { player, spells, vfx, cam, combat, engine } = this.ctx, a = PATH_ART.tigerfist, r = a.radius + 0.35 * player.extraOf('tigerfist'), m = this.mul('tigerfist');
    this.kit.cast('palmRight', 0.6, true);
    vfx.aura(player.pos, GOLD, 18, 1.4, true);
    this.kit.after(a.delay, () => {
      const p = this.ahead(a.reach), w = player.yaw;
      for (let i = 0; i < 4; i++) { const q = this.ahead(1 + i * 1.1); vfx.dust(q.x, q.y, q.z, 8, 3 + i, DUSTY, 0.5); }
      for (const k of [-0.35, 0, 0.35]) spells.shard(p.x + Math.sin(w + k) * 1.1, p.z + Math.cos(w + k) * 1.1, 1.1, GOLD, 0.55);
      combat.shockwave(p.x, p.z, r, GOLD, 0.8); vfx.impact(p.clone().setY(p.y + 1.1), GOLD, 3, engine.camera, 0.24);
      this.ctx.sound('slam'); this.ctx.sound('hitHeavy', undefined, 0.8); cam.shake(0.5); cam.kick(10);
      combat.blast(player, p.x, p.z, r, S.tigerfist, m);
    }, true);
  }
  private quake(): void {
    const { player, spells, vfx, cam, combat } = this.ctx, a = PATH_ART.quake, m = this.mul('quake'), x = player.pos.x, z = player.pos.z;
    this.kit.cast('slam', 0.75, true);
    for (let k = 0; k < this.count('quake'); k++) this.kit.after(0.26 + k * a.interval, () => {
      const r = a.radius + a.step * k, n = 5 + k * 2;
      combat.shockwave(x, z, r, GOLD, 0.55);
      if (k < 3) for (let i = 0; i < Math.min(n, 5); i++) { const w = ((i + k * 0.4) / Math.min(n, 5)) * TAU; spells.shard(x + Math.cos(w) * r * 0.8, z + Math.sin(w) * r * 0.8, 0.8 + 0.25 * k, GOLD, 0.6); }
      vfx.dust(x, this.y(x, z), z, 20, r * 1.6, DUSTY, 0.7);
      this.ctx.sound('slam', undefined, 0.8); cam.shake(0.4);
      combat.blast(player, x, z, r, S.quake, m);
    }, k === 0);
  }
  private goldbell(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.goldbell, n = this.count('goldbell'), m = this.mul('goldbell');
    this.kit.cast('seal', 0.6, true);
    player.raiseBell(a.shield * (1 + 0.1 * (player.rank('goldbell') - 1)), a.interval * n + 0.4);
    spells.pillar(player.pos.x, player.pos.y, player.pos.z, 1.7, 7, GOLD_LOW, 0.8); vfx.aura(player.pos, GOLD, 40, 2, true); this.ctx.sound('gong'); cam.kick(6);
    for (let i = 0; i < n; i++) this.kit.after(0.4 + i * a.interval, () => {
      const { x, y, z } = player.pos;
      spells.dome(x, y + 0.9, z, 1.55, GOLD, a.interval * 0.95); vfx.ring(x, y, z, a.radius * 1.2, GOLD_LOW, 0.6);
      this.ctx.sound('gong', undefined, 0.45);
      combat.blast(player, x, z, a.radius, S.goldbell, m);
    });
  }
  private elephant(): void {
    const { player, spells, vfx, cam, combat, world } = this.ctx, a = PATH_ART.elephant, n = this.count('elephant'), m = this.mul('elephant'), at = this.kit.spot(a.range, 5);
    this.kit.cast('skyPalm', 0.95, true);
    cam.pull(1.5, n * a.interval + 0.5);
    for (let i = 0; i < n; i++) {
      const heavy = 0.75 + i * 0.25, r = a.radius * (0.85 + 0.1 * i);
      this.kit.after(0.12 + i * a.interval, () => {
        if (at.e?.alive) { at.x = at.e.pos.x; at.z = at.e.pos.z; }
        const x = at.x, z = at.z, y = this.y(x, z);
        spells.rune(x, z, r, GOLD, 0.7);
        // Dấu chân khổng lồ: bàn tay lớn ấn từ trời xuống, mỗi lần một lớn hơn
        spells.bigHand(x, y, z, player.yaw + i * 0.6, r * 0.8, 4, GOLD, 0.36);
        this.kit.after(0.36, () => {
          combat.shockwave(x, z, r, GOLD, 0.6 + i * 0.15); spells.pillar(x, y, z, r * 0.7, 4 + i, GOLD, 0.35); vfx.dust(x, y, z, 30, 6, DUSTY, 0.8);
          this.ctx.sound('slam', undefined, heavy); cam.shake(0.4 + i * 0.15); if (i === n - 1) world.flash(0.25);
          combat.blast(player, x, z, r, S.elephant, m * heavy);
        });
      }, i === 0);
    }
  }
  private bloodburst(): void {
    const { player, spells, vfx, cam, combat, world, engine } = this.ctx, a = PATH_ART.bloodburst, r = a.radius + 0.5 * player.extraOf('bloodburst');
    this.kit.cast('summon', a.delay + 0.45, true);
    this.pay(a.pay); this.ctx.sound('stealth', undefined, 1.3);
    spells.rune(player.pos.x, player.pos.z, r, BLOOD, a.delay + 0.4);
    this.kit.after(a.delay, () => {
      const { x, y, z } = player.pos, m = this.mul('bloodburst') * (1 + a.rage * (1 - player.hp / player.maxHp));
      spells.dome(x, y + 0.6, z, r * 0.9, BLOOD, 0.45); spells.pillar(x, y, z, r * 0.45, 8, BLOOD, 0.5); combat.shockwave(x, z, r, BLOOD, 1);
      for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU; spells.shard(x + Math.cos(w) * r * 0.6, z + Math.sin(w) * r * 0.6, 1.7, BLOOD, 0.6); }
      vfx.sparks(player.center(), BLOOD, 46, 11, 0.08); this.ctx.sound('slam'); this.ctx.sound('thunder', undefined, 0.5); world.flash(0.2); cam.shake(0.8); engine.slowMotion(0.18, 0.5);
      combat.blast(player, x, z, r, S.bloodburst, m);
    }, true);
  }

  // ───────────── Pháp Tu ─────────────
  private firelotus(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.firelotus, n = this.count('firelotus'), m = this.mul('firelotus'), at = this.kit.spot(a.range, 5);
    this.kit.cast('seal', 0.55);
    spells.lotus(at.x, at.z, 2.7, FLAME, 1.35 + n * a.interval); spells.rune(at.x, at.z, 2.7, FLAME, 1);
    this.ctx.sound('summon', undefined, 0.6);
    this.kit.after(0.42, () => { combat.shockwave(at.x, at.z, 2, FLAME, 0.4); spells.pillar(at.x, this.y(at.x, at.z), at.z, 1.1, 4.5, FLAME, 0.55); combat.blast(player, at.x, at.z, a.radius, S.firelotus, m); }, true);
    for (let i = 0; i < n; i++) this.kit.after(0.56 + i * a.interval, () => {
      const w = (i / n) * TAU + player.yaw, p = this.at(at.x + Math.cos(w) * a.petal, at.z + Math.sin(w) * a.petal);
      spells.pillar(p.x, p.y, p.z, 0.6, 2.8, FLAME, 0.4); vfx.ring(p.x, p.y, p.z, a.radius, FLAME, 0.35); vfx.sparks(p.setY(p.y + 0.4), FLAME, 14, 7);
      this.ctx.sound('hitHeavy', p, 0.5); cam.shake(0.14);
      combat.blast(player, p.x, p.z, a.radius, S.firelotus, m);
    });
  }
  private icelance(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.icelance, m = this.mul('icelance');
    this.kit.cast('waveCast', 0.6);
    const x = player.pos.x, z = player.pos.z, w = player.yaw;
    for (let i = 0; i < this.count('icelance'); i++) this.kit.after(0.22 + i * a.interval, () => {
      const d = 1.6 + i * a.step, side = (i % 2 ? 0.35 : -0.35), p = this.at(x + Math.sin(w) * d + Math.cos(w) * side, z + Math.cos(w) * d - Math.sin(w) * side);
      spells.shard(p.x, p.z, 1.7 + i * 0.16, ICE, 1.1); vfx.sparks(p.clone().setY(p.y + 0.5), ICE, 10, 5); vfx.ring(p.x, p.y, p.z, a.radius, ICE, 0.35);
      this.ctx.sound('swordFall', p, 0.45); cam.shake(0.12);
      for (const e of this.ctx.enemies) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < a.radius + e.radius) this.kit.chillFor(e);
      combat.blast(player, p.x, p.z, a.radius, S.icelance, m);
    }, i === 0);
  }
  private stormcage(): void {
    const { player, spells, cam } = this.ctx, a = PATH_ART.stormcage, n = this.count('stormcage') + 2 * player.extraOf('stormcage'), m = this.mul('stormcage'), at = this.kit.spot(a.range, 6);
    this.kit.cast('summon', 0.7, true);
    spells.rune(at.x, at.z, a.spread + a.radius, STORM, 0.5 + n * a.interval); cam.pull(1.35, 1.6);
    for (let i = 0; i < n; i++) this.kit.after(0.4 + i * a.interval, () => {
      if (at.e?.alive) { at.x += (at.e.pos.x - at.x) * 0.5; at.z += (at.e.pos.z - at.z) * 0.5; }
      // Cứ bốn đạo thì một đạo đánh ngay tâm, còn lại chạy vòng quanh lồng
      const w = i * 2.1, r = i % 4 ? a.spread * 0.7 : 0;
      this.kit.strikeAt(at.x + Math.cos(w) * r, at.z + Math.sin(w) * r, a.radius, S.stormcage, m, STORM, i % 4 ? 0.2 : 0.55);
      if (i % 3 === 0) { const u = this.at(at.x + Math.cos(w) * (a.spread + 1), at.z + Math.sin(w) * (a.spread + 1), 0.4), v = this.at(at.x + Math.cos(w + 2.1) * (a.spread + 1), at.z + Math.sin(w + 2.1) * (a.spread + 1), 3); spells.bolt(u, v, STORM, 0.2, 0.3); }
    }, i === 0);
  }
  private fiveseal(): void {
    const { player, spells, vfx, combat, cam, world } = this.ctx, a = PATH_ART.fiveseal, extra = player.extraOf('fiveseal'), m = this.mul('fiveseal'), at = this.kit.spot(a.range, 5);
    this.kit.cast('summon', 0.8, true);
    spells.rune(at.x, at.z, a.radius * 1.3, GOLD, 0.7 + (a.count + extra) * a.interval); this.ctx.sound('summon'); cam.pull(1.35, 1.8);
    for (let i = 0; i < a.count + extra; i++) this.kit.after(0.4 + i * a.interval, () => {
      if (at.e?.alive) { at.x = at.e.pos.x; at.z = at.e.pos.z; }
      const el = ELEMENTS[i % 5], c = this.kit.hot(el), w = (i / 5) * TAU, y = this.y(at.x, at.z);
      spells.sigil(new THREE.Vector3(at.x + Math.cos(w) * 2.4, y + 4.4, at.z + Math.sin(w) * 2.4), player.yaw, 1.1, c, 0.6);
      spells.launch(-1, new THREE.Vector3(at.x + Math.cos(w) * 2.4, y + 4.4, at.z + Math.sin(w) * 2.4), new THREE.Vector3(at.x, y, at.z), 0.17, c, (p) => {
        spells.pillar(p.x, p.y, p.z, a.radius * 0.5, 5.5, c, 0.45); combat.shockwave(p.x, p.z, a.radius, c, 0.4); vfx.sparks(p.clone().setY(p.y + 0.5), c, 18, 8);
        this.ctx.sound('hitHeavy', p, 0.8); if (i >= a.count + extra - 1) world.flash(0.25);
        combat.blast(player, p.x, p.z, a.radius, SEALS[el], m);
      }, 0, 1.8);
    }, i === 0);
  }
  private hellfire(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.hellfire, n = this.count('hellfire') + 2 * player.extraOf('hellfire'), m = this.mul('hellfire'), at = this.kit.spot(a.range, 5);
    this.kit.cast('summon', 0.7, true);
    this.ctx.sound('stealth', undefined, 1.4); cam.pull(1.3, 1.4);
    spells.lotus(at.x, at.z, a.radius * 0.85, HELL, 1.6);
    for (let i = 0; i < n; i++) this.kit.after(0.45 + i * a.interval, () => {
      if (i % 5 === 0) spells.rune(at.x, at.z, a.radius, HELL, Math.min(2.6, (n - i) * a.interval + 0.4));
      for (let k = 0; k < 2; k++) { const w = i * 2.4 + k * 3.1, r = a.radius * (0.25 + 0.6 * ((i * 0.37 + k * 0.5) % 1)), p = this.at(at.x + Math.cos(w) * r, at.z + Math.sin(w) * r); spells.pillar(p.x, p.y, p.z, 0.55, 2.6 + (i % 3) * 0.7, k ? BLOOD : HELL, 0.7); vfx.aura(p, HELL, 5, 1.2, false); }
      if (i % 3 === 0) this.ctx.sound('hitHeavy', this.at(at.x, at.z), 0.35);
      combat.blast(player, at.x, at.z, a.radius, S.hellfire, m);
    }, i === 0);
  }

  // ───────────── Linh Tu ─────────────
  private foxswarm(): void {
    const { player, vfx, spells } = this.ctx, a = PATH_ART.foxswarm, n = this.count('foxswarm'), m = this.mul('foxswarm'), foes = this.kit.targets(a.range), c = this.kit.hot(player.element);
    this.kit.cast('seal', 0.5);
    spells.rune(player.pos.x, player.pos.z, 1.8, c, 0.8); vfx.aura(player.pos, c, 22, 1.4, true); this.ctx.sound('stealth', undefined, 1.2);
    for (let i = 0; i < n; i++) { const w = player.yaw + (i / (n - 1) - 0.5) * 3.6; this.kit.wisp(player.center(new THREE.Vector3()).add(this.q.set(Math.sin(w) * 0.7, 0.1, Math.cos(w) * 0.7)), new THREE.Vector3(Math.sin(w), 0.35, Math.cos(w)).multiplyScalar(a.speed), foes.length ? foes[i % foes.length] : null, a.life, 0.1 + i * 0.05, S.foxswarm, m, c, 'fox'); }
  }
  private revival(): void {
    const { player, spells, vfx, combat } = this.ctx, a = PATH_ART.revival, n = a.count + player.extraOf('revival'), m = this.mul('revival');
    this.kit.cast('seal', 0.7, true);
    spells.lotus(player.pos.x, player.pos.z, 2.2, JADE, 1.6); spells.pillar(player.pos.x, player.pos.y, player.pos.z, 1.4, 6, JADE, 0.9); this.ctx.sound('breakthrough', undefined, 0.5);
    for (let i = 0; i < n; i++) this.kit.after(0.3 + i * a.interval, () => {
      const { x, z } = player.pos;
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * a.heal));
      vfx.aura(player.pos, JADE, 14, 1.6, true); vfx.ring(x, player.pos.y, z, a.radius, JADE_LOW, 0.55);
      for (let k = 0; k < 2; k++) { const w = i * 1.9 + k * 3.14; spells.shard(x + Math.cos(w) * a.radius * 0.72, z + Math.sin(w) * a.radius * 0.72, 1.2, JADE, 0.9); }
      combat.blast(player, x, z, a.radius, S.revival, m);
    }, i === 0);
  }
  private azuredragon(): void {
    const { player, spells, vfx, combat, cam, world } = this.ctx, a = PATH_ART.azuredragon, n = this.count('azuredragon'), m = this.mul('azuredragon');
    this.kit.cast('waveCast', 0.8, true);
    const x = player.pos.x, z = player.pos.z, w = player.yaw, end = n * a.step + 3, from = this.at(x - Math.sin(w) * 2, z - Math.cos(w) * 2, 1.9), to = this.at(x + Math.sin(w) * (end + 5), z + Math.cos(w) * (end + 5), 2.2);
    spells.rune(x, z, 2.4, JADE, 0.9); this.ctx.sound('thunder', undefined, 0.6); cam.pull(1.5, 1.3);
    this.kit.after(0.24, () => { spells.dragon(from, to, 1.5, JADE, ((end + 7) / a.step) * a.interval * 1.05); this.ctx.sound('breakthrough', undefined, 0.7); world.flash(0.2); cam.kick(9); }, true);
    for (let i = 0; i < n; i++) this.kit.after(0.4 + i * a.interval, () => {
      const p = this.at(x + Math.sin(w) * (1.5 + i * a.step), z + Math.cos(w) * (1.5 + i * a.step));
      vfx.ring(p.x, p.y, p.z, a.radius, JADE, 0.4); vfx.dust(p.x, p.y, p.z, 6, 3, DUSTY, 0.4); if (i % 2 === 0) { spells.pillar(p.x, p.y, p.z, 0.7, 3, JADE, 0.35); this.ctx.sound('hitHeavy', p, 0.5); }
      cam.shake(0.16);
      combat.blast(player, p.x, p.z, a.radius, S.azuredragon, m);
    });
  }
  private phoenix(): void {
    const { player, spells, vfx, combat, cam, world } = this.ctx, a = PATH_ART.phoenix, n = this.count('phoenix'), m = this.mul('phoenix'), foes = this.kit.targets(a.range), at = this.kit.spot(a.range, 6);
    this.kit.cast('summon', 0.8, true);
    spells.rune(player.pos.x, player.pos.z, 2.6, PHOENIX, 1); this.ctx.sound('summon'); cam.pull(1.45, 1.8);
    for (let i = 0; i < n; i++) { const w = player.yaw + (i % 2 ? 1 : -1) * (0.5 + (i >> 1) * 0.3), wait = 0.15 + (i >> 1) * 0.09; this.kit.wisp(player.center(new THREE.Vector3()).add(this.q.set(Math.sin(w), 0.9, Math.cos(w))), new THREE.Vector3(Math.sin(w), 0.4, Math.cos(w)).multiplyScalar(a.speed), foes.length ? foes[i % foes.length] : null, a.life, wait, S.phoenix, m, PHOENIX, 'bird'); }
    for (const s of [-1, 1]) this.kit.after(0.2, () => { const o = this.at(player.pos.x + Math.cos(player.yaw) * s * 2, player.pos.z - Math.sin(player.yaw) * s * 2, 1.4); spells.bird(o, this.at(at.x - Math.cos(player.yaw) * s, at.z + Math.sin(player.yaw) * s, 3.2), 0.9, PHOENIX, 0.75); });
    this.kit.after(0.85, () => {
      if (at.e?.alive) { at.x = at.e.pos.x; at.z = at.e.pos.z; }
      const to = this.at(at.x, at.z, 0.6), from = new THREE.Vector3(at.x - Math.sin(player.yaw) * 9, to.y + 9, at.z - Math.cos(player.yaw) * 9);
      spells.rune(at.x, at.z, a.radius, PHOENIX, 0.9); spells.bird(from, to, 2.8, PHOENIX, 0.52); this.ctx.sound('breakthrough', undefined, 0.6);
      this.kit.after(0.46, () => {
        combat.shockwave(at.x, at.z, a.radius, PHOENIX, 0.9); spells.lotus(at.x, at.z, a.radius * 0.8, PHOENIX, 0.9); spells.pillar(at.x, to.y - 0.6, at.z, a.radius * 0.5, 8, PHOENIX, 0.6); vfx.sparks(to, PHOENIX, 44, 10, 0.07);
        this.ctx.sound('slam'); world.flash(0.25); cam.shake(0.6);
        combat.blast(player, at.x, at.z, a.radius, S.finale, a.finale * player.powerOf('phoenix'));
      });
    }, true);
  }
  private corpsebomb(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.corpsebomb, n = this.count('corpsebomb'), m = this.mul('corpsebomb'), foes = this.kit.targets(a.range), front = this.ahead(4.5);
    this.kit.cast('summon', 0.7, true);
    vfx.aura(player.pos, SOUL, 30, 1.8, true); this.ctx.sound('stealth', undefined, 1.5);
    for (let i = 0; i < n; i++) this.kit.after(0.28 + i * 0.13, () => {
      const e = foes.length ? foes[i % foes.length] : null, w = i * 2.3, p = this.at((e ? e.pos.x : front.x) + Math.cos(w) * 1.1, (e ? e.pos.z : front.z) + Math.sin(w) * 1.1);
      spells.rune(p.x, p.z, 1.3, SOUL, a.fuse + 0.2); spells.shard(p.x, p.z, 1.9, SOUL, a.fuse + 0.1); vfx.dust(p.x, p.y, p.z, 12, 2, DUSTY, 0.6);
      this.kit.after(a.fuse, () => {
        spells.dome(p.x, p.y + 0.5, p.z, a.radius * 0.85, BLOOD, 0.35); combat.shockwave(p.x, p.z, a.radius, SOUL, 0.5); vfx.sparks(p.clone().setY(p.y + 0.8), BLOOD, 26, 9, 0.07);
        this.ctx.sound('slam', p, 0.8); cam.shake(0.3);
        combat.blast(player, p.x, p.z, a.radius, S.corpsebomb, m);
      });
    }, i === 0);
  }

  // ───────────── Chiêu thêm của bốn đường ─────────────
  /** Kẻ địch trong hình quạt trước mặt. */
  private fan(reach: number, cone: number): Enemy[] {
    const { player, enemies } = this.ctx;
    return enemies.filter((e) => { const d = player.distTo(e.pos); return e.alive && d < reach + e.radius && (d < 1.6 || Math.abs(wrapAngle(player.yawTo(e.pos) - player.yaw)) < cone); });
  }
  private skywheel(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.skywheel, n = this.count('skywheel'), m = this.mul('skywheel'), c = this.kit.hot(player.element), w = player.yaw, x = player.pos.x, z = player.pos.z;
    this.kit.cast('waveCast', 0.6);
    this.ctx.sound('summon', undefined, 0.6);
    // Đi ra n nhịp, dừng một nhịp ở đầu xa, quay về n nhịp
    const beats = n * 2, gap = (a.time * 2) / beats;
    for (let i = 0; i < beats; i++) this.kit.after(0.16 + i * gap, () => {
      const k = 1 - Math.abs((i + 0.5) / n - 1), d = 1.2 + a.reach * Math.sin((k * Math.PI) / 2), back = i >= n, ox = back ? player.pos.x + (x - player.pos.x) * k : x, oz = back ? player.pos.z + (z - player.pos.z) * k : z, p = this.at(ox + Math.sin(w) * d, oz + Math.cos(w) * d, 1);
      for (let b = 0; b < 4; b++) { const u = i * 1.1 + (b * TAU) / 4, v = u + 1.5; spells.launch(-1, new THREE.Vector3(p.x + Math.cos(u) * 1.5, p.y, p.z + Math.sin(u) * 1.5), new THREE.Vector3(p.x + Math.cos(v) * 1.5, p.y, p.z + Math.sin(v) * 1.5), gap * 1.2, c, null, 0, 0.95); }
      if (i % 2 === 0) { vfx.ring(p.x, p.y - 0.9, p.z, a.radius, STEEL_LOW, 0.3); this.ctx.sound('slash', p, 0.55, i); }
      combat.blast(player, p.x, p.z, a.radius, S.skywheel, m);
      if (i === n) cam.kick(4);
    }, i === 0);
  }
  private flashcut(): void {
    const { player, spells, vfx, combat, cam, engine, world } = this.ctx, a = PATH_ART.flashcut, n = this.count('flashcut'), m = this.mul('flashcut'), c = this.kit.hot(player.element), at = this.kit.spot(a.reach, 5);
    if (at.e) player.yaw = player.yawTo(at.e.pos);
    const w = player.yaw, x = player.pos.x, z = player.pos.z;
    this.kit.cast('dash', 0.6, true);
    player.invuln = Math.max(player.invuln, 0.35); player.rig.setGlow(5);
    vfx.ghost(player.rig, c, 0.6); this.ctx.sound('dash'); cam.kick(8); engine.rushBlur(1);
    for (let i = 0; i < 6; i++) this.kit.after(i * 0.02, () => { player.moveBy((Math.sin(w) * a.reach) / 6, (Math.cos(w) * a.reach) / 6); vfx.ghost(player.rig, c, 0.35); });
    for (let i = 0; i < n; i++) this.kit.after(a.delay + i * a.interval, () => {
      const len = Math.hypot(player.pos.x - x, player.pos.z - z), side = (i - (n - 1) / 2) * 0.5, p = this.at(x + Math.cos(w) * side, z - Math.sin(w) * side, 1 + (i % 2) * 0.35), q = this.at(x + Math.sin(w) * (len + 1) - Math.cos(w) * side, z + Math.cos(w) * (len + 1) + Math.sin(w) * side, 1.3 - (i % 2) * 0.35);
      spells.launch(-1, p, q, 0.09, c, null, 0, 1.5);
      if (i === 0) { player.rig.setGlow(0); world.flash(0.14); this.ctx.sound('slashHeavy'); } else this.ctx.sound('slash', undefined, 0.7, i);
      cam.shake(0.22);
      for (const e of this.ctx.enemies) if (e.alive && distToSegment(e.pos.x, e.pos.z, x, z, x + Math.sin(w) * (len + 1), z + Math.cos(w) * (len + 1)) < a.width + e.radius) { vfx.impact(e.center(this.q), c, 1.4, engine.camera, 0.16); combat.strike(player, e, S.flashcut, m, e.center(new THREE.Vector3())); }
    });
  }
  private swordtide(): void {
    const { player, spells, cam, combat, vfx } = this.ctx, a = PATH_ART.swordtide, n = this.count('swordtide'), m = this.mul('swordtide'), c = this.kit.hot(player.element);
    this.kit.spot(a.reach, 5); this.kit.cast('waveCast', 0.4 + n * a.interval, true);
    spells.sigil(player.center(new THREE.Vector3()).add(this.q.set(-Math.sin(player.yaw) * 0.7, 1.1, -Math.cos(player.yaw) * 0.7)), player.yaw, 2, c, 0.5 + n * a.interval); this.ctx.sound('summon', undefined, 0.8); cam.pull(1.25, 1.1);
    for (let k = 0; k < n; k++) this.kit.after(0.28 + k * a.interval, () => {
      const w = player.yaw, o = player.pos, blades = a.blades + k * 2;
      for (let i = 0; i < blades; i++) { const u = w + ((i + 0.5) / blades - 0.5) * a.cone * 2, d = a.reach * (0.9 + (i % 3) * 0.07); spells.launch(-1, new THREE.Vector3(o.x + Math.sin(u) * 0.8, o.y + 1 + (i % 2) * 0.7, o.z + Math.cos(u) * 0.8), this.at(o.x + Math.sin(u) * d, o.z + Math.cos(u) * d, 0.7), 0.22, c, null, (i % 3) * 0.018, 1); }
      vfx.dust(o.x + Math.sin(w) * 2, o.y, o.z + Math.cos(w) * 2, 12, 3, DUSTY, 0.4); this.ctx.sound('wave', undefined, 0.8); this.ctx.sound('swordFall', undefined, 0.5); cam.shake(0.24); cam.kick(4);
      this.kit.after(0.1, () => { for (const e of this.fan(a.reach, a.cone)) combat.strike(player, e, S.swordtide, m, e.center(new THREE.Vector3())); });
    }, k === 0);
  }
  private lionroar(): void {
    const { player, vfx, spells, cam, combat, engine } = this.ctx, a = PATH_ART.lionroar, reach = a.reach + 0.6 * player.extraOf('lionroar'), m = this.mul('lionroar');
    this.kit.spot(reach, 4); this.kit.cast('roar', 0.7, true);
    vfx.aura(player.pos, GOLD, 18, 1.3, true);
    this.kit.after(a.delay, () => {
      const w = player.yaw, { x, y, z } = player.pos;
      for (let i = 0; i < 5; i++) this.kit.after(i * 0.045, () => { const d = 1 + i * (reach / 5), p = this.at(x + Math.sin(w) * d, z + Math.cos(w) * d); spells.sigil(p.clone().setY(p.y + 1.3), w, 0.6 + i * 0.42, GOLD, 0.28); vfx.dust(p.x, p.y, p.z, 9, 3 + i, DUSTY, 0.55); });
      vfx.ring(x, y, z, 3.2, GOLD_LOW, 0.4); this.ctx.sound('gong', undefined, 1.1); this.ctx.sound('slam', undefined, 0.7); cam.shake(0.6); cam.kick(8); engine.rushBlur(0.6);
      for (const e of this.fan(reach, a.cone)) { this.kit.chillFor(e); combat.strike(player, e, S.lionroar, m, e.center(new THREE.Vector3())); }
    }, true);
  }
  private skyfall(): void {
    const { player, spells, vfx, cam, combat, world } = this.ctx, a = PATH_ART.skyfall, r = a.radius + 0.3 * player.extraOf('skyfall'), m = this.mul('skyfall'), at = this.kit.spot(a.range, 6);
    this.kit.cast('leapSlam', a.delay + 0.4, true);
    player.invuln = Math.max(player.invuln, a.delay + 0.05);
    const gap = Math.max(0, Math.hypot(at.x - player.pos.x, at.z - player.pos.z) - 1.2), dir = Math.atan2(at.x - player.pos.x, at.z - player.pos.z), steps = 16;
    spells.rune(at.x, at.z, r, GOLD, a.delay + 0.15); this.ctx.sound('jump'); vfx.dust(player.pos.x, player.pos.y, player.pos.z, 14, 2.4, DUSTY, 0.4);
    for (let i = 0; i < steps; i++) this.kit.after(0.06 + (i * (a.delay - 0.08)) / steps, () => { player.moveBy((Math.sin(dir) * gap) / steps, (Math.cos(dir) * gap) / steps); if (i % 4 === 0) vfx.ghost(player.rig, GOLD, 0.3); });
    this.kit.after(a.delay, () => {
      const { x, y, z } = player.pos;
      combat.shockwave(x, z, r, GOLD, 1); spells.pillar(x, y, z, r * 0.5, 5, GOLD, 0.45); vfx.dust(x, y, z, 34, 7, DUSTY, 0.9);
      for (let i = 0; i < 7; i++) { const u = (i / 7) * TAU + 0.3; spells.shard(x + Math.cos(u) * r * 0.8, z + Math.sin(u) * r * 0.8, 1.3, GOLD, 0.6); }
      this.ctx.sound('slam', undefined, 1.2); cam.shake(0.8); world.flash(0.15);
      combat.blast(player, x, z, r, S.skyfall, m);
    });
  }
  private fistrain(): void {
    const { player, vfx, cam, combat, engine } = this.ctx, a = PATH_ART.fistrain, n = this.count('fistrain'), m = this.mul('fistrain');
    this.kit.spot(4, 3); this.kit.cast('palmRight', 0.3 + n * a.interval, true);
    for (let i = 0; i < n; i++) this.kit.after(0.14 + i * a.interval, () => {
      const last = i === n - 1, p = this.ahead(a.reach), u = player.yaw + Math.PI / 2, s = (i % 2 ? 1 : -1) * (0.2 + (i % 3) * 0.22);
      if (i % 2 === 0) player.rig.play(i % 4 ? 'palmRight' : 'palmLeft', a.interval * 0.8, a.interval * 0.6, 0.12, 0.03);
      vfx.impact(new THREE.Vector3(p.x + Math.sin(u) * s, p.y + 0.8 + (i % 4) * 0.25, p.z + Math.cos(u) * s), GOLD, last ? 3 : 1.3, engine.camera, last ? 0.26 : 0.14);
      this.ctx.sound(last ? 'slam' : 'hit', undefined, last ? 1 : 0.6); cam.shake(last ? 0.55 : 0.1); if (last) { combat.shockwave(p.x, p.z, a.radius * 1.3, GOLD, 0.6); cam.kick(9); }
      player.moveBy(Math.sin(player.yaw) * 0.09, Math.cos(player.yaw) * 0.09);
      combat.blast(player, p.x, p.z, a.radius * (last ? 1.25 : 1), last ? S.lastfist : S.fistrain, m * (last ? a.last : 1));
    }, i === 0);
  }
  private chainbolt(): void {
    const { player, spells, vfx, combat, cam, engine } = this.ctx, a = PATH_ART.chainbolt, n = this.count('chainbolt') + player.extraOf('chainbolt'), m = this.mul('chainbolt'), at = this.kit.spot(a.range, 5);
    this.kit.cast('seal', 0.5);
    let from = player.center(new THREE.Vector3()).add(this.q.set(Math.sin(player.yaw) * 0.6, 0.2, Math.cos(player.yaw) * 0.6)).clone(), prev: Enemy | null = null;
    const seen = new Map<Enemy, number>(), rank = (e: Enemy): number => (seen.get(e) ?? 0) * 100 + Math.hypot(e.pos.x - from.x, e.pos.z - from.z);
    spells.sigil(from.clone(), player.yaw, 0.9, STORM, 0.5);
    for (let i = 0; i < n; i++) this.kit.after(0.18 + i * a.interval, () => {
      const near = this.ctx.enemies.filter((e) => e.alive && Math.hypot(e.pos.x - from.x, e.pos.z - from.z) < (i ? a.hop : a.range)), others = near.filter((e) => e !== prev), pick: Enemy | null = i === 0 ? at.e ?? near[0] ?? null : others.sort((p, q) => rank(p) - rank(q))[0] ?? near[0] ?? null;
      if (!pick) { if (i === 0) spells.bolt(from, this.at(at.x, at.z, 0.4), STORM, 0.34, 0.3); return; }
      const to = pick.center(new THREE.Vector3());
      // Còn một kẻ thì sét vòng qua điểm bên cạnh rồi quay lại
      if (pick === prev) from = to.clone().add(this.q.set(Math.cos(i * 2.3) * 2.2, 0.9, Math.sin(i * 2.3) * 2.2));
      spells.bolt(from, to, STORM, 0.34, 0.3); vfx.impact(to, STORM, 1.4, engine.camera, 0.16); vfx.sparks(to, STORM, 12, 7);
      this.ctx.sound('thunder', to, i === 0 ? 0.6 : 0.28); cam.shake(0.12);
      combat.strike(player, pick, S.chainbolt, m, to.clone()); from = to; prev = pick; seen.set(pick, (seen.get(pick) ?? 0) + 1);
    }, i === 0);
  }
  private tornado(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.tornado, n = this.count('tornado') + player.extraOf('tornado'), m = this.mul('tornado');
    this.kit.spot(12, 5); this.kit.cast('waveCast', 0.6);
    const x = player.pos.x, z = player.pos.z, w = player.yaw; cam.pull(1.25, 1.4); this.ctx.sound('wave', undefined, 0.9);
    for (let i = 0; i < n; i++) this.kit.after(0.24 + i * a.interval, () => {
      const d = 2 + i * a.step, p = this.at(x + Math.sin(w) * d, z + Math.cos(w) * d);
      spells.pillar(p.x, p.y, p.z, 0.8, 5.2, WIND, a.interval * 1.9); spells.pillar(p.x, p.y, p.z, 1.5, 3.4, WIND, a.interval * 1.6); vfx.dust(p.x, p.y, p.z, 14, 4, DUSTY, 0.6);
      for (let k = 0; k < 3; k++) { const u = i * 1.7 + (k * TAU) / 3, h = 0.7 + k * 1.1, r = 0.9 + k * 0.45; vfx.ring(p.x, p.y + h, p.z, r, WIND, 0.32); vfx.particle(p.x + Math.cos(u) * r, p.y + h, p.z + Math.sin(u) * r, -Math.sin(u) * 6, 2.5, Math.cos(u) * 6, WIND, 0.07, 0.5, 0, 0, true, 1.5); }
      if (i % 2 === 0) this.ctx.sound('dash', p, 0.5);
      for (const e of this.ctx.enemies) { const dx = p.x - e.pos.x, dz = p.z - e.pos.z, far = Math.hypot(dx, dz); if (e.alive && far < a.radius * 1.9 && far > 0.4) { const k = (a.pull * (e.def.boss ? 0.15 : 1)) / far; e.push.x += dx * k; e.push.z += dz * k; } }
      combat.blast(player, p.x, p.z, a.radius, S.tornado, m);
    }, i === 0);
  }
  private meteors(): void {
    const { player, spells, vfx, combat, cam, world } = this.ctx, a = PATH_ART.meteors, n = this.count('meteors') + player.extraOf('meteors'), m = this.mul('meteors'), at = this.kit.spot(a.range, 6), foes = this.kit.targets(a.range);
    this.kit.cast('summon', 0.8, true);
    spells.rune(at.x, at.z, a.spread + 1, FLAME, 0.9); this.ctx.sound('summon'); cam.pull(1.45, 0.6 + n * a.interval);
    for (let i = 0; i < n; i++) this.kit.after(0.36 + i * a.interval, () => {
      // Cứ ba khối thì một khối nhắm thẳng vào địch, còn lại rơi rải quanh
      const e = i % 3 === 0 && foes.length ? foes[(i / 3) % foes.length] : null, u = i * 2.4, r = a.spread * Math.sqrt(((i * 0.618) % 1) * 0.9 + 0.1), x = e?.alive ? e.pos.x : at.x + Math.cos(u) * r, z = e?.alive ? e.pos.z : at.z + Math.sin(u) * r, to = this.at(x, z);
      const drop = 0.34, from = new THREE.Vector3(x - Math.sin(player.yaw) * 4 + 3, to.y + 11, z - Math.cos(player.yaw) * 4), way = to.clone().sub(from), long = way.length();
      this.ctx.projectiles.fire({ type: 'orb', ghost: true, src: player, from, yaw: Math.atan2(way.x, way.z), pitch: Math.asin(way.y / long), speed: long / drop, life: drop, radius: 0.95, spec: S.meteors, mul: 0, color: FLAME });
      this.kit.after(drop, () => {
        const p = to.clone(); combat.shockwave(p.x, p.z, a.radius, FLAME, 0.35); spells.pillar(p.x, p.y, p.z, a.radius * 0.45, 3.6, FLAME, 0.4); vfx.sparks(p.clone().setY(p.y + 0.4), FLAME, 20, 9, 0.07);
        this.ctx.sound('hitHeavy', p, 0.7); if (i % 4 === 0) world.flash(0.12);
        combat.blast(player, p.x, p.z, a.radius, S.meteors, m);
      });
    }, i === 0);
  }
  private thornbind(): void {
    const { player, spells, vfx, combat } = this.ctx, a = PATH_ART.thornbind, n = this.count('thornbind'), m = this.mul('thornbind'), foes = this.kit.targets(a.range).slice(0, a.targets), front = this.ahead(4);
    this.kit.cast('seal', 0.55); this.ctx.sound('stealth', undefined, 1);
    vfx.aura(player.pos, JADE, 16, 1.2, false);
    for (let i = 0; i < n; i++) this.kit.after(0.2 + i * a.interval, () => {
      const list = foes.filter((e) => e.alive), spots = list.length ? list.map((e) => e.pos) : [front];
      for (const [k, p] of spots.entries()) { spells.rune(p.x, p.z, 1.1, JADE, a.interval + 0.1); for (let s = 0; s < 3; s++) { const u = i * 0.8 + k + (s * TAU) / 3; spells.shard(p.x + Math.cos(u) * 0.75, p.z + Math.sin(u) * 0.75, 1.3 + i * 0.2, JADE, a.interval + 0.15); } }
      this.ctx.sound('swordFall', undefined, 0.35);
      for (const e of list) { this.kit.chillFor(e); if (!e.def.boss) e.push.set(0, 0, 0); combat.strike(player, e, S.thornbind, m, e.center(new THREE.Vector3())); }
    }, i === 0);
  }
  private moonwell(): void {
    const { player, spells, vfx, combat } = this.ctx, a = PATH_ART.moonwell, n = this.count('moonwell') + player.extraOf('moonwell'), m = this.mul('moonwell'), x = player.pos.x, z = player.pos.z, y = this.y(x, z);
    this.kit.cast('seal', 0.6, true);
    spells.lotus(x, z, 2.6, MOON, 1.6); spells.pillar(x, y, z, 1.6, 7, MOON, 0.9); this.ctx.sound('breakthrough', undefined, 0.45);
    for (let i = 0; i < n; i++) this.kit.after(0.3 + i * a.interval, () => {
      spells.rune(x, z, a.radius, MOON, a.interval * 1.15); if (i % 2 === 0) vfx.ring(x, y, z, a.radius, MOON_LOW, 0.6);
      const u = i * 2.4; spells.pillar(x + Math.cos(u) * a.radius * 0.6, y, z + Math.sin(u) * a.radius * 0.6, 0.35, 3, MOON, 0.6);
      if (player.alive && Math.hypot(player.pos.x - x, player.pos.z - z) < a.radius) { player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * a.heal)); player.mp = Math.min(player.maxMp, player.mp + player.maxMp * a.mp); vfx.aura(player.pos, MOON, 8, 1.2, true); }
      combat.blast(player, x, z, a.radius, S.moonwell, m);
    }, i === 0);
  }
  private beasttide(): void {
    const { player, spells, vfx, combat, cam } = this.ctx, a = PATH_ART.beasttide, n = this.count('beasttide'), m = this.mul('beasttide'), c = this.kit.hot(player.element);
    this.kit.spot(a.reach, 6); this.kit.cast('summon', 0.7, true);
    const x = player.pos.x, z = player.pos.z, w = player.yaw, cx = Math.cos(w), sz = -Math.sin(w), run = 0.62;
    spells.rune(x, z, 2.6, JADE, 0.9); this.ctx.sound('summon', undefined, 0.8); cam.pull(1.35, 1.3);
    for (let k = 0; k < n; k++) this.kit.after(0.3 + k * a.interval, () => {
      // Mỗi hàng ba con chạy song song; đi được một phần ba quãng thì xét chạm một lần
      const hit = new Set<Enemy>();
      for (let i = -1; i <= 1; i++) { const s = i * 1.7 + (k % 2 ? 0.7 : -0.3), from = this.at(x + cx * s - Math.sin(w) * 1.5, z + sz * s - Math.cos(w) * 1.5, 0.9), to = this.at(x + cx * s + Math.sin(w) * a.reach, z + sz * s + Math.cos(w) * a.reach, 0.9), v = to.clone().sub(from).divideScalar(run); this.kit.wisp(from, v, null, run, 0, S.beasttide, 0, i ? JADE : c, 'fox'); }
      this.ctx.sound('slam', undefined, 0.5);
      for (let q = 0; q < 6; q++) this.kit.after((q * run) / 6, () => {
        const d = (q + 0.7) * (a.reach / 6), p = this.at(x + Math.sin(w) * d, z + Math.cos(w) * d); vfx.dust(p.x, p.y, p.z, 9, 3.4, DUSTY, 0.55); cam.shake(0.09);
        for (const e of this.ctx.enemies) { if (!e.alive || hit.has(e)) continue; const dx = e.pos.x - x, dz = e.pos.z - z, along = dx * Math.sin(w) + dz * Math.cos(w), side = Math.abs(dx * cx + dz * sz); if (Math.abs(along - d) < a.reach / 6 && side < a.width + e.radius) { hit.add(e); combat.strike(player, e, S.beasttide, m, e.center(new THREE.Vector3())); } }
      });
    }, k === 0);
  }

  // ───────────── Nhát thứ ba của liên hoàn ─────────────
  finish(path: PathId): void {
    const { player, spells, vfx, combat, cam } = this.ctx, c = this.kit.hot(player.element), m = FINISH.damage * player.skillPower;
    if (path === 'kiem') this.crescent(player.yaw, { speed: 19, life: 0.42 }, 0.8, S.finish, m, c);
    else if (path === 'the') { const p = this.ahead(1.7); combat.shockwave(p.x, p.z, 1.9, GOLD, 0.3); spells.shard(p.x, p.z, 0.9, GOLD, 0.45); this.ctx.sound('slam', undefined, 0.4); cam.kick(3); combat.blast(player, p.x, p.z, 1.9, S.finish, m); }
    else if (path === 'phap') { const e = this.kit.targets(7)[0], p = e ? this.at(e.pos.x, e.pos.z) : this.ahead(2.4); spells.pillar(p.x, p.y, p.z, 0.7, 3.4, c, 0.4); vfx.ring(p.x, p.y, p.z, 1.6, c, 0.35); vfx.sparks(p.clone().setY(p.y + 0.5), c, 14, 6); this.ctx.sound('hitHeavy', p, 0.4); combat.blast(player, p.x, p.z, 1.5, S.finish, m); }
    else { const e = this.kit.targets(10)[0] ?? null; for (const s of [-1, 1]) { const w = player.yaw + s * 1.1; this.kit.wisp(player.center(new THREE.Vector3()), new THREE.Vector3(Math.sin(w), 0.3, Math.cos(w)).multiplyScalar(12), e, 1.4, 0.05, S.finish, m * 0.55, c, 'fox'); } }
  }
}
