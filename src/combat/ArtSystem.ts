import * as THREE from 'three';
import { CHILL, SPIRIT, trialRate } from '../core/build';
import { ART, ELEMENT_INFO, FINISH, PATH_ART, MOVE, POWER, REALM } from '../core/balance';
import { clamp01, TAU } from '../core/math';
import type { ArtId, ClipName, Element, MoveId, PathArtId, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { Held } from '../fx/SpellFx';
import type { GameContext } from '../game/context';
import { PathArts, type ArtKit } from './PathArts';

type Hit = { damage: number; posture: number; knockback?: number };
const spec = (id: string, h: Hit, hitStop = 0): StrikeSpec => ({ id, kind: 'normal', damage: h.damage, posture: h.posture, knockback: h.knockback ?? 0.6, hitStop, ranged: true });
const LIGHTNING = new THREE.Color(0.3, 0.5, 1.2), GOLD = new THREE.Color(1.05, 0.58, 0.11), VOID = new THREE.Color(0.45, 0.22, 1.15), PALE = new THREE.Color(0.55, 0.9, 1.1), BLOOD = new THREE.Color(1, 0.08, 0.1), SOUL = new THREE.Color(0.75, 0.12, 0.42), DUSTY = new THREE.Color(0.4, 0.42, 0.36);
const WISP = new THREE.Color(1, 0.75, 0.85);
const HOT = Object.fromEntries(Object.entries(ELEMENT_INFO).map(([k, v]) => [k, new THREE.Color(v.color).multiplyScalar(0.98)])) as Record<Element, THREE.Color>;
/** Màu phát sáng của chiêu theo hệ kiếm ý đang dùng. */
export const hotColor = (e: Element): THREE.Color => HOT[e];
const S = {
  talisman: spec('talisman', ART.talisman, 0.03), thunder: spec('thunder', ART.thunder, 0.03), array: spec('array', ART.array), burst: spec('array', { damage: ART.array.burst, posture: ART.array.burstPosture, knockback: 5 }, 0.1),
  dharma: spec('dharma', ART.dharma, 0.07), palm: spec('palm', ART.palm, 0.16), domain: spec('domain', ART.domain), shield: spec('swordShield', MOVE.swordShield), lance: spec('swordLance', MOVE.swordLance, 0.14),
  air: spec('airWave', MOVE.airWave, 0.02), dodge: spec('dodgeWave', MOVE.dodgeWave, 0.03), rain: spec('rain', ART.rain), claw: spec('claw', ART.claw, 0.08), souls: spec('souls', ART.souls), bolt: spec('comboThunder', MOVE.comboThunder, 0.05), homing: spec('homing', POWER.homing), body: spec('thunderBody', POWER.thunderBody),
};

interface Seeker { sword: number; paper: ReturnType<GameContext['spells']['paper']> | null; pos: THREE.Vector3; vel: THREE.Vector3; target: Actor | null; life: number; wait: number; spec: StrikeSpec; mul: number; blast: number; color: THREE.Color; /** Phần sát thương hút lại thành máu. */ drain?: number }
interface Later { t: number; run: () => void; /** Bị đánh gãy lúc vận công thì bỏ. */ breaks: boolean }
interface Field { kind: 'array' | 'domain'; x: number; z: number; t: number; tick: number; time: number; radius: number; slow: number; swords: number[]; rune: Held; dome: Held; color: THREE.Color; n: number }

/** Thần thông: phù lục, dẫn lôi, kiếm trận, pháp tướng, đại thủ ấn, kiếm vực, và phần linh kiếm của các biến chiêu. */
export class ArtSystem {
  private readonly later: Later[] = [];
  private readonly seekers: Seeker[] = [];
  private fields: Field[] = [];
  private guard: { t: number; tick: number; swords: number[]; dome: Held } | null = null;
  private dharmaT = 0;
  private trial: { left: number; t: number; total: number; hits: number; passed: number; pills: number; done: (ok: boolean) => void } | null = null;
  private readonly chill = new WeakMap<Actor, number>();
  private clock = 0;
  private critAt = 0;
  private spiritT = 0;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  /** Bí kỹ riêng của bốn đường tu. */
  private readonly paths: PathArts;
  /** Đồ nghề cho PathArts và ArmsArts mượn. */
  readonly kit: ArtKit;
  constructor(private readonly ctx: GameContext) {
    this.kit = {
      after: (t, run, breaks) => this.after(t, run, breaks), targets: (r) => this.targets(r), spot: (r, a) => this.spot(r, a), cast: (c, t, a) => this.cast(c, t, a),
      strikeAt: (x, z, r, s, mul, c, loud) => this.strikeAt(x, z, r, s, mul, c, loud), chillFor: (e) => { this.chill.set(e, this.clock + CHILL.time); }, hot: (e) => HOT[e],
      wisp: (pos, vel, target, life, wait, spec, mul, color, beast) => { const { spells } = this.ctx; this.seekers.push({ sword: beast ? -1 : spells.take(color), paper: beast ? spells.beast(beast, color, beast === 'fox' ? 0.95 : 0.42) : null, pos, vel, target, life, wait, spec, mul, blast: 0, color }); this.trace(pos, target ?? undefined, vel.length(), wait, color); },
    };
    this.paths = new PathArts(ctx, this.kit);
  }

  /** Đang vận công, chưa phóng ra. */
  get busy(): boolean { return this.later.some((l) => l.breaks); }
  get dharmaLeft(): number { return this.dharmaT; }
  get inTrial(): boolean { return this.trial !== null; }
  get shielded(): boolean { return this.guard !== null; }
  /** Hệ số thời gian của địch trong kiếm trận hoặc kiếm vực. */
  slowOf(e: Enemy): number { if (e.remote) return 1; let k = 1; for (const f of this.fields) if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < f.radius) k = Math.min(k, f.slow); if ((this.chill.get(e) ?? 0) > this.clock) k = Math.min(k, CHILL.slow); return e.def.boss ? 0.5 + k * 0.5 : k; }

  reset(): void {
    this.later.length = 0;
    for (const s of this.seekers) this.kill(s);
    this.seekers.length = 0;
    for (const f of this.fields) this.close(f);
    this.fields = [];
    if (this.guard) { this.guard.swords.forEach((i) => this.ctx.spells.drop(i)); this.guard.dome.end(); this.guard = null; }
    this.dharmaT = 0; this.trial = null;
    this.ctx.vfx.phantomOff();
  }
  interrupt(): void { for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].breaks) this.later.splice(i, 1); }

  private after(t: number, run: () => void, breaks = false): void { this.later.push({ t, run, breaks }); }
  private get color(): THREE.Color { return HOT[this.ctx.player.element]; }
  private get power(): number { return this.ctx.player.skillPower; }
  /** Địch gần nhất, mục tiêu đang khóa đứng đầu. */
  private targets(range: number): Enemy[] {
    const { enemies, player, lockTarget } = this.ctx;
    const score = (e: Enemy): number => (e === lockTarget ? -99 : player.distTo(e.pos));
    return enemies.filter((e) => e.alive && e.stealth < 0.7 && player.distTo(e.pos) < range + e.radius).sort((a, b) => score(a) - score(b));
  }
  /** Điểm đặt chiêu: dưới chân mục tiêu, hoặc trước mặt nếu không có ai. */
  private spot(range: number, ahead: number): { x: number; z: number; e: Enemy | null } {
    const { player, collision } = this.ctx, e = this.targets(range)[0] ?? null;
    if (e) return { x: e.pos.x, z: e.pos.z, e };
    const p = this.p.set(player.pos.x + Math.sin(player.yaw) * ahead, 0, player.pos.z + Math.cos(player.yaw) * ahead);
    collision.resolve(p, 0.3);
    return { x: p.x, z: p.z, e: null };
  }
  private hand(): THREE.Vector3 { return this.ctx.player.center(new THREE.Vector3()).add(this.q.set(Math.sin(this.ctx.player.yaw) * 0.5, 0.25, Math.cos(this.ctx.player.yaw) * 0.5)); }
  private cast(clip: ClipName, time: number, armor = false): void {
    const { player } = this.ctx;
    player.aimAssist(16);
    if (player.state === 'fly') return; // Đang bay thì thi triển ngay trên kiếm
    player.beginCast(time, armor);
    player.rig.play(clip, time * 0.4, time * 0.3, time * 0.55);
  }

  // ───────────── Thi triển ─────────────
  start(id: Exclude<ArtId, 'fly'>): void { if (id in PATH_ART) this.paths.run(id as PathArtId); else this[id as Exclude<ArtId, 'fly' | PathArtId>](); }

  private talisman(): void {
    const { player, spells, vfx } = this.ctx, a = ART.talisman, foes = this.targets(a.range), c = this.color;
    this.cast('seal', 0.5);
    this.ctx.sound('stealth', undefined, 1.4);
    vfx.aura(player.pos, c, 14, 1, true);
    for (let i = 0; i < a.count; i++) {
      const k = i / (a.count - 1) - 0.5, yaw = player.yaw + k * 1.9, pos = this.hand().add(this.q.set(Math.cos(player.yaw) * -k * 2, 0.35 - Math.abs(k), Math.sin(player.yaw) * k * 2));
      this.seekers.push({ sword: -1, paper: spells.paper(c), pos, vel: new THREE.Vector3(Math.sin(yaw), 0.22, Math.cos(yaw)).multiplyScalar(a.speed), target: foes.length ? foes[i % foes.length] : null, life: a.life, wait: 0.2 + i * 0.07, spec: S.talisman, mul: a.damage * this.ctx.player.powerOf('talisman'), blast: a.radius, color: c });
      this.trace(pos, foes[i % Math.max(1, foes.length)], a.speed, 0.2 + i * 0.07, c);
    }
  }
  private thunder(): void {
    const { player, spells, vfx, cam } = this.ctx, a = ART.thunder, y = this.ctx.collision.heightAt(player.pos.x, player.pos.z);
    this.cast('summon', 0.62);
    spells.rune(player.pos.x, player.pos.z, 2.2, LIGHTNING, 1.1);
    spells.sigil(this.p.set(player.pos.x, y + 6.5, player.pos.z), player.yaw, 1.6, LIGHTNING, 1);
    vfx.aura(player.pos, LIGHTNING, 20, 1.8, true);
    this.ctx.sound('summon', undefined, 0.6);
    cam.kick(5);
    for (let i = 0; i < a.count; i++) this.after(a.delay + i * a.interval, () => {
      const foes = this.targets(a.range), e = foes[i % Math.max(1, foes.length)], off = disc(e ? 0.5 : 3.5);
      const x = e ? e.pos.x + off[0] : player.pos.x + Math.sin(player.yaw) * 5 + off[0], z = e ? e.pos.z + off[1] : player.pos.z + Math.cos(player.yaw) * 5 + off[1];
      this.strikeAt(x, z, a.radius, S.thunder, a.damage * this.ctx.player.powerOf('thunder'), LIGHTNING, i === 0 ? 0.9 : 0.35);
    }, i === 0);
  }
  /** Một đạo thiên lôi đánh xuống (x, z). */
  private strikeAt(x: number, z: number, radius: number, s: StrikeSpec | null, mul: number, c: THREE.Color, loud: number): void {
    const { collision, spells, vfx, cam, combat, player } = this.ctx, y = collision.heightAt(x, z), to = new THREE.Vector3(x, y, z);
    spells.bolt(new THREE.Vector3(x + (Math.random() - 0.5) * 5, y + 14, z + (Math.random() - 0.5) * 5), to, c, 0.3, 0.36);
    spells.pillar(x, y, z, radius * 0.3, 5, c, 0.3);
    vfx.ring(x, y, z, radius * 1.2, c, 0.4);
    vfx.sparks(to.clone().setY(y + 0.3), c, 14, 7);
    vfx.flashLight(x, y + 1.4, z, c, 34);
    this.ctx.sound('thunder', to, loud);
    this.ctx.sound('hitHeavy', to, 0.7);
    cam.shake(0.24);
    if (s) combat.blast(player, x, z, radius, s, mul);
  }
  private array(): void {
    const { spells, collision, cam } = this.ctx, a = ART.array, c = this.color;
    this.cast('seal', 0.66, true);
    const at = this.spot(a.range, 5), y = collision.heightAt(at.x, at.z), swords: number[] = [];
    for (let i = 0; i < a.swords; i++) swords.push(spells.take(c));
    this.fields.push({ kind: 'array', x: at.x, z: at.z, t: 0, tick: 0.5, time: a.time, radius: a.radius, slow: a.slow, swords, rune: spells.rune(at.x, at.z, a.radius * 1.12, c), dome: spells.dome(at.x, y, at.z, a.radius, c), color: c, n: 0 });
    this.ctx.sound('summon');
    cam.kick(6);
    cam.pull(1.25, a.time);
  }
  private domain(): void {
    const { player, spells, world, cam, engine } = this.ctx, a = ART.domain;
    this.cast('summon', 0.8, true);
    const x = player.pos.x, z = player.pos.z, y = player.pos.y;
    this.fields.push({ kind: 'domain', x, z, t: 0, tick: 0.6, time: a.time, radius: a.radius, slow: a.slow, swords: [], rune: spells.rune(x, z, a.radius, VOID), dome: spells.dome(x, y, z, a.radius, VOID, 0, true), color: VOID, n: 0 });
    spells.show('slashes', x, z, 0);
    this.ctx.sound('breakthrough', undefined, 0.7);
    this.ctx.sound('thunder', undefined, 0.6);
    world.flash(0.4);
    cam.pull(1.3, 2.2);
    engine.slowMotion(0.35, 0.45);
    cam.kick(14);
  }
  private dharma(): void {
    const { player, vfx, spells, world, cam, engine } = this.ctx;
    this.cast('summon', 0.9, true);
    this.dharmaT = ART.dharma.time * (player.realm >= REALM.homing ? 1.5 : 1);
    vfx.phantomOn(player.rig, GOLD);
    spells.rune(player.pos.x, player.pos.z, 4, GOLD, 1.6);
    spells.pillar(player.pos.x, player.pos.y, player.pos.z, 2, 12, GOLD, 1.2);
    vfx.ring(player.pos.x, player.pos.y, player.pos.z, 7, GOLD, 0.8);
    vfx.aura(player.pos, GOLD, 60, 3, true);
    this.ctx.sound('breakthrough');
    this.ctx.sound('gong', undefined, 0.6);
    world.flash(0.4);
    engine.slowMotion(0.4, 0.4);
    cam.shake(0.5);
    cam.kick(12);
  }
  /** Người chơi vừa vung kiếm: pháp tướng chém theo một nhát trước mặt. */
  onSwing(): void {
    if (this.dharmaT <= 0) return;
    const { player, combat, cam } = this.ctx, a = ART.dharma, e = this.targets(6)[0], x = e ? e.pos.x : player.pos.x + Math.sin(player.yaw) * a.reach, z = e ? e.pos.z : player.pos.z + Math.cos(player.yaw) * a.reach;
    this.after(0.09, () => {
      combat.shockwave(x, z, a.radius, GOLD, 0.35);
      this.ctx.spells.pillar(x, this.ctx.collision.heightAt(x, z), z, a.radius * 0.6, 3.5, GOLD, 0.35);
      this.ctx.sound('slam', undefined, 0.5);
      cam.kick(2);
      combat.blast(player, x, z, a.radius, S.dharma, a.damage * this.ctx.player.powerOf('dharma'));
    });
  }
  private palm(): void {
    const { player, spells, vfx, combat, cam, engine, world, collision } = this.ctx, a = ART.palm;
    this.cast('skyPalm', 1.05, true);
    const at = this.spot(a.range, 6), y = collision.heightAt(at.x, at.z);
    spells.rune(at.x, at.z, a.radius, GOLD, a.delay + 0.5);
    spells.bigHand(at.x, y, at.z, player.yaw, a.radius * 0.9, 5, GOLD, a.delay);
    this.ctx.sound('gong', undefined, 0.8);
    cam.pull(1.55, a.delay + 0.6);
    this.after(a.delay, () => {
      combat.shockwave(at.x, at.z, a.radius, GOLD, 1);
      vfx.dust(at.x, y, at.z, 46, 7, DUSTY, 0.8);
      spells.pillar(at.x, y, at.z, a.radius * 0.8, 3.5, GOLD, 0.4);
      this.ctx.sound('slam');
      this.ctx.sound('execute', undefined, 0.6);
      world.flash(0.25);
      cam.shake(0.9);
      engine.slowMotion(0.3, 0.4);
      combat.blast(player, at.x, at.z, a.radius, S.palm, a.damage * this.ctx.player.powerOf('palm'));
    });
  }

  // ───────────── Chiêu của Tiên đạo và Ma đạo ─────────────
  private rain(): void {
    const { player, spells, vfx, combat, collision, cam } = this.ctx, a = ART.rain, n = Math.floor(a.time / a.interval), aim = this.spot(a.range, 5);
    this.cast('summon', 0.6, true);
    let e = aim.e, x = aim.x, z = aim.z;
    spells.rune(player.pos.x, player.pos.z, 2.4, PALE, 1); spells.sigil(new THREE.Vector3(x, collision.heightAt(x, z) + 9, z), player.yaw, 2.6, PALE, a.time);
    this.ctx.sound('summon', undefined, 0.8); cam.pull(1.3, a.time * 0.8);
    for (let i = 0; i < n; i++) this.after(0.4 + i * a.interval, () => {
      if (!e?.alive) e = this.targets(a.range)[0] ?? null;
      if (e) { x = e.pos.x; z = e.pos.z; }
      const o = disc(i % 3 ? a.spread : 0.3), to = new THREE.Vector3(x + o[0], 0, z + o[1]); to.y = collision.heightAt(to.x, to.z);
      const mul = a.damage * this.ctx.player.powerOf('rain');
      spells.launch(-1, new THREE.Vector3(to.x + o[1] * 0.5, to.y + 10, to.z - o[0] * 0.5), to, 0.2, PALE, (p) => { vfx.sparks(p, PALE, 8, 6); vfx.ring(p.x, p.y, p.z, a.radius * 0.8, PALE, 0.3); if (i % 3 === 0) this.ctx.sound('swordFall', p, 0.5); combat.blast(player, p.x, p.z, a.radius, S.rain, mul); });
    }, i === 0);
  }
  private crane(): void {
    const { player, spells, vfx, skills } = this.ctx;
    this.cast('seal', 0.55);
    skills.aides.summonCranes();
    spells.rune(player.pos.x, player.pos.z, 2.6, PALE, 1.2); spells.pillar(player.pos.x, player.pos.y, player.pos.z, 1.1, 7, PALE, 0.7); vfx.aura(player.pos, PALE, 34, 1.8, true);
    this.ctx.sound('summon');
  }
  private claw(): void {
    const { player, vfx, cam, combat, collision, spells } = this.ctx, a = ART.claw;
    this.cast('skyPalm', 0.6, true);
    vfx.aura(player.pos, BLOOD, 26, 1.6, true); this.ctx.sound('stealth', undefined, 1.3);
    this.after(a.delay, () => {
      const foes = this.targets(a.range).filter((e) => !e.def.boss).slice(0, 4), fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), x = player.pos.x + fx * a.reach, z = player.pos.z + fz * a.reach;
      for (const e of this.targets(a.range).slice(0, 5)) spells.bolt(player.center(new THREE.Vector3()), e.center(new THREE.Vector3()), BLOOD, 0.3, 0.3);
      // Kéo dần trong vài nhịp để không xuyên vật cản
      for (let i = 1; i <= 6; i++) this.after((a.pull * i) / 6, () => { for (const e of foes) if (e.alive) { const k = 1 / (7 - i); e.moveBy((x - e.pos.x) * k, (z - e.pos.z) * k); } });
      this.after(a.pull + 0.03, () => {
        const near = this.ctx.enemies.filter((e) => e.alive && !e.remote && (Math.hypot(e.pos.x - x, e.pos.z - z) < a.radius + e.radius || (e.def.boss && player.distTo(e.pos) < a.range))), before = near.reduce((s, e) => s + e.hp, 0);
        for (let i = -1; i <= 1; i++) spells.bolt(new THREE.Vector3(x - fz * i * 0.8 - fx * 0.8, player.pos.y + 2.4, z + fx * i * 0.8 - fz * 0.8), new THREE.Vector3(x - fz * i * 0.8 + fx * 1.2, collision.heightAt(x, z) + 0.2, z + fx * i * 0.8 + fz * 1.2), BLOOD, 0.34, 0.32);
        combat.shockwave(x, z, a.radius, BLOOD, 0.5); this.ctx.sound('slashHeavy'); cam.shake(0.35); cam.kick(6);
        for (const e of near) combat.strike(player, e, S.claw, a.damage * this.ctx.player.powerOf('claw'), e.center(new THREE.Vector3()));
        this.drink((before - near.reduce((s, e) => s + e.hp, 0)) * a.drain);
      });
    }, true);
  }
  private drink(hp: number): void { const { player, vfx } = this.ctx; if (hp <= 0 || !player.alive) return; player.hp = Math.min(player.maxHp, player.hp + Math.min(hp, player.maxHp * 0.3)); vfx.aura(player.pos, BLOOD, 16, 1.2, true); }
  private souls(): void {
    const { player, spells, vfx, cam } = this.ctx, a = ART.souls, foes = this.targets(a.range);
    this.cast('summon', 0.7, true);
    spells.rune(player.pos.x, player.pos.z, 3, SOUL, 1.4); spells.sigil(new THREE.Vector3(player.pos.x - Math.sin(player.yaw), player.pos.y + 3, player.pos.z - Math.cos(player.yaw)), player.yaw, 1.7, SOUL, 1.4); vfx.aura(player.pos, SOUL, 40, 2.2, true);
    this.ctx.sound('thunder', undefined, 0.4); this.ctx.sound('stealth', undefined, 1.4); cam.pull(1.3, 1.2);
    for (let i = 0; i < a.count; i++) {
      const w = (i / a.count) * TAU, pos = player.center(new THREE.Vector3()).add(this.q.set(Math.cos(w) * 1.3, 0.9 + (i % 3) * 0.45, Math.sin(w) * 1.3));
      this.seekers.push({ sword: -1, paper: null, pos, vel: new THREE.Vector3(Math.cos(w), 0.7, Math.sin(w)).multiplyScalar(a.speed), target: foes.length ? foes[i % foes.length] : null, life: a.life, wait: 0.3 + i * 0.05, spec: S.souls, mul: a.damage * this.ctx.player.powerOf('souls'), blast: 0, color: SOUL, drain: a.leech });
      this.trace(pos, foes[i % Math.max(1, foes.length)], a.speed, 0.3 + i * 0.05, SOUL);
    }
  }

  // ───────────── Linh kiếm của biến chiêu ─────────────
  move(id: MoveId): void {
    const { player, spells, vfx, cam, world, collision, combat } = this.ctx, c = this.color, y = player.pos.y;
    if (id === 'swordShield') {
      this.cast('seal', 0.4);
      if (this.guard) this.guard.swords.forEach((i) => spells.drop(i));
      this.guard?.dome.end();
      this.guard = { t: MOVE.swordShield.time, tick: 0.2, swords: Array.from({ length: MOVE.swordShield.swords }, () => spells.take(c)), dome: spells.dome(player.pos.x, y + 0.9, player.pos.z, 1.5, c) };
      this.ctx.sound('summon', undefined, 0.8);
      vfx.ring(player.pos.x, y, player.pos.z, 2.6, c, 0.5);
    } else if (id === 'swordLance') {
      const m = MOVE.swordLance;
      this.cast('summon', m.cast, true);
      const at = this.spot(m.range, 5), gy = collision.heightAt(at.x, at.z), sky = new THREE.Vector3(at.x - Math.sin(player.yaw) * 3, gy + 11, at.z - Math.cos(player.yaw) * 3), sword = spells.take(c);
      spells.rune(at.x, at.z, m.radius, c, m.release + m.fall + 0.4);
      for (let i = 0; i < 10; i++) { const o = disc(5); spells.launch(-1, new THREE.Vector3(sky.x + o[0], sky.y - 6 + Math.random() * 4, sky.z + o[1]), sky, m.release, c, null, 0, 0.8); }
      spells.pose(sword, sky, this.q.set(at.x, gy, at.z).sub(sky), 0.01);
      this.ctx.sound('summon', undefined, 0.8);
      cam.pull(1.4, 0.9);
      this.after(m.release, () => spells.launch(sword, sky, new THREE.Vector3(at.x, gy, at.z), m.fall, c, (p) => {
        combat.shockwave(p.x, p.z, m.radius, c, 0.8);
        spells.pillar(p.x, p.y, p.z, m.radius * 0.6, 9, c, 0.55);
        vfx.sparks(p.clone().setY(p.y + 0.4), c, 40, 10, 0.07);
        this.ctx.sound('swordFall', p, 1.3);
        this.ctx.sound('slam', p, 0.8);
        world.flash(0.3);
        cam.shake(0.5);
        combat.blast(player, p.x, p.z, m.radius, S.lance, m.damage * player.powerOf('swords'));
      }, 0, 5.4), true);
    } else if (id === 'airWave') {
      const m = MOVE.airWave;
      this.cast('seal', m.cast);
      player.vy = Math.max(player.vy, 2.6);
      for (let i = 0; i < m.count; i++) this.after(m.first + i * m.interval, () => {
        const foes = this.targets(m.range), e = foes[i % Math.max(1, foes.length)], o = disc(e ? 0.4 : 1.6), a = (i / m.count) * Math.PI - Math.PI / 2;
        const from = player.center(new THREE.Vector3()).add(this.q.set(-Math.cos(player.yaw) * Math.sin(a) * 1.5, 0.4 + Math.cos(a), Math.sin(player.yaw) * Math.sin(a) * 1.5));
        const to = e ? e.center(new THREE.Vector3()) : new THREE.Vector3(player.pos.x + Math.sin(player.yaw) * 6 + o[0], 0, player.pos.z + Math.cos(player.yaw) * 6 + o[1]);
        if (!e) to.y = collision.heightAt(to.x, to.z);
        this.ctx.sound('slash', undefined, 0.5, i);
        spells.launch(-1, from, to, 0.17, c, (p) => { vfx.sparks(p, c, 10, 6); vfx.impact(p, c, 1.1, this.ctx.engine.camera, 0.16); if (e?.alive) combat.strike(player, e, S.air, m.damage * player.powerOf('wave'), p); else combat.blast(player, p.x, p.z, 1, S.air, m.damage * player.powerOf('wave')); });
      }, i === 0);
    } else if (id === 'dodgeWave') {
      const m = MOVE.dodgeWave;
      vfx.ghost(player.rig, c, 0.5);
      this.ctx.sound('wave', undefined, 0.6);
      this.volley(m.count, S.dodge, m.damage * player.powerOf('wave'), m.range, c);
    } else if (id === 'comboThunder') {
      const m = MOVE.comboThunder, yaw = (player.aimAssist(10), player.yaw), x = player.pos.x, z = player.pos.z;
      player.beginCast(m.cast, true);
      player.rig.play('slash3', m.first * 0.9, 0.12, m.cast - m.first);
      player.rig.setGlow(5);
      vfx.aura(player.pos, LIGHTNING, 22, 1.5, true);
      for (let i = 0; i < m.count; i++) this.after(m.first + i * m.interval, () => {
        if (i === 0) player.rig.setGlow(0);
        const d = 1.6 + i * m.step;
        this.strikeAt(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, m.radius, S.bolt, m.damage * player.powerOf('thunder'), LIGHTNING, i === 0 ? 0.8 : 0.25);
      }, i === 0);
    }
  }
  /** Bóng kiếm tự đuổi theo địch. */
  private volley(n: number, s: StrikeSpec, mul: number, range: number, c: THREE.Color): void {
    const { player, spells } = this.ctx, foes = this.targets(range);
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) - 0.5 : 0, pos = player.center(new THREE.Vector3()).add(this.q.set(-Math.cos(player.yaw) * k * 2.2, 0.8 - Math.abs(k) * 0.8, Math.sin(player.yaw) * k * 2.2));
      this.seekers.push({ sword: spells.take(c), paper: null, pos, vel: new THREE.Vector3(Math.sin(player.yaw + k), 0.15, Math.cos(player.yaw + k)).multiplyScalar(19), target: foes.length ? foes[i % foes.length] : null, life: 1.4, wait: 0.12 + i * 0.06, spec: s, mul, blast: 0, color: c });
      this.trace(pos, foes[i % Math.max(1, foes.length)], 19, 0.12 + i * 0.06, c);
    }
  }
  private trace(from: THREE.Vector3, e: Enemy | undefined, speed: number, wait: number, c: THREE.Color): void { if (e) { const to = e.center(new THREE.Vector3()); this.ctx.duel?.trace(from, to, Math.max(0.15, from.distanceTo(to) / speed), wait, c); } }
  /** Hợp Thể: thức thứ ba gọi linh kiếm. */
  onComboFinish(): void {
    const { player } = this.ctx, path = player.build.path;
    if (path && player.level >= FINISH.level && !this.ctx.duel) this.paths.finish(path);
    if (player.realm >= REALM.homing) this.volley(POWER.homing.count, S.homing, POWER.homing.damage * this.power, 9, this.color);
  }
  /** Độ Kiếp, Lôi linh căn, thiên phú: chém trúng có lúc dẫn sét. Băng linh căn làm địch chậm lại. */
  onMeleeHit(e: Actor): void {
    const { player } = this.ctx;
    if (player.build.roots.odd === 'bang') this.chill.set(e, this.clock + CHILL.time);
    if (Math.random() >= (player.realm >= REALM.thunderBody ? POWER.thunderBody.chance : 0) + player.mods.thunder) return;
    this.after(0.05, () => this.strikeAt(e.pos.x, e.pos.z, 1.4, S.body, POWER.thunderBody.damage * this.power, LIGHTNING, 0.25));
  }
  /** Kiếm Tu: chí mạng gọi một linh kiếm, nghỉ ngắn giữa hai lần để chém đám đông không tràn kiếm. */
  onCrit(): void { if (this.ctx.player.mods.swordHeart > 0 && this.clock > this.critAt) { this.critAt = this.clock + 0.5; this.volley(1, S.homing, SPIRIT.damage * this.power, 9, this.color); } }
  /** Linh kiếm theo chủ, tự tìm địch ở gần. */
  private tickSpirits(dt: number): void {
    const { player, enemies } = this.ctx;
    this.clock += dt;
    if (!player.mods.spirits || !player.alive || (this.spiritT -= dt) > 0) return;
    this.spiritT = 0.3;
    if (!enemies.some((e) => e.alive && e.alerted && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < SPIRIT.range)) return;
    this.spiritT = SPIRIT.every;
    this.volley(player.mods.spirits, S.homing, SPIRIT.damage * this.power, SPIRIT.range, this.color);
  }

  // ───────────── Lôi kiếp ─────────────
  tribulation(count: number, pills: number, done: (ok: boolean) => void): void {
    this.trial = { left: count, t: POWER.tribulation.first, total: count, hits: 0, passed: 0, pills, done };
    this.ctx.events.emit('notice', { text: `Thiên kiếp giáng lâm, tránh ${count} đạo lôi! Tỉ lệ ${Math.round(trialRate(count, 0, 0, pills) * 100)}%`, tone: 'warn' });
    this.ctx.sound('thunder');
  }
  private tickTrial(dt: number): void {
    const r = this.trial, b = POWER.tribulation, { player, vfx, collision } = this.ctx;
    if (!r || (r.t -= dt) > 0) return;
    const rate = (): number => trialRate(r.total, r.passed - r.hits, r.hits, r.pills);
    if (r.left <= 0) {
      this.trial = null;
      const ok = Math.random() < rate();
      if (ok) { this.ctx.spells.pillar(player.pos.x, player.pos.y, player.pos.z, 2, 14, GOLD, 1.4); vfx.ring(player.pos.x, player.pos.y, player.pos.z, 7, GOLD, 1); }
      r.done(ok);
      return;
    }
    r.left--;
    r.t = r.left ? b.interval : b.warn + 0.8;
    const n = r.left % 3 === 0 ? 3 : 1;
    let struck = false;
    this.after(b.warn + 0.02, () => { r.passed++; if (struck) r.hits++; this.ctx.events.emit('notice', { text: `${struck ? 'Trúng lôi' : 'Tránh được'}: tỉ lệ vượt kiếp ${Math.round(rate() * 100)}%`, tone: struck ? 'warn' : 'gold' }); });
    for (let i = 0; i < n; i++) {
      const o = i ? disc(4.5) : [0, 0], x = player.pos.x + o[0], z = player.pos.z + o[1];
      vfx.warnCircle(x, collision.heightAt(x, z), z, b.radius, VOID, b.warn);
      this.after(b.warn, () => {
        this.strikeAt(x, z, b.radius, null, 0, VOID, i ? 0.3 : 0.9);
        this.ctx.world.flash(0.5);
        if (!player.alive || player.invuln > 0 || Math.hypot(player.pos.x - x, player.pos.z - z) > b.radius + 0.2) return;
        // Thiên kiếp rèn thân chứ không giết: luôn chừa lại một chút máu
        const amount = Math.min(Math.round(player.maxHp * b.damage), Math.max(0, Math.ceil(player.hp) - 1));
        struck = true;
        player.hp -= amount;
        player.onHurt(player.pos, amount, true);
        this.ctx.engine.hurtFlash(0.6);
        this.ctx.events.emit('damage', { pos: player.center(), amount, multiplier: 1, toPlayer: true, outcome: 'hit', critical: false });
      });
    }
  }

  // ───────────── Mỗi tick ─────────────
  private kill(s: Seeker): void { s.paper?.end(); if (s.sword >= 0) this.ctx.spells.drop(s.sword); }
  private close(f: Field): void { f.rune.end(); f.dome.end(); f.swords.forEach((i) => this.ctx.spells.drop(i)); }

  update(dt: number): void {
    const { player } = this.ctx;
    for (let i = 0; i < this.later.length; i++) {
      const l = this.later[i];
      if ((l.t -= dt) > 0) continue;
      this.later.splice(i--, 1);
      if (player.alive) l.run();
    }
    this.tickSeekers(dt);
    this.fields = this.fields.filter((f) => this.tickField(f, dt));
    this.tickGuard(dt);
    this.tickTrial(dt);
    this.tickSpirits(dt);
    if (this.dharmaT > 0) {
      this.dharmaT -= dt;
      this.ctx.cam.pull(1.8, 0.2);
      if (Math.random() < 0.5) this.ctx.vfx.aura(player.pos, GOLD, 1, 1.6, false);
      if (this.dharmaT <= 0 || !player.alive) { this.dharmaT = 0; this.ctx.vfx.phantomOff(); }
    }
  }
  private tickSeekers(dt: number): void {
    const { spells, vfx, combat, player, collision } = this.ctx;
    for (let i = this.seekers.length - 1; i >= 0; i--) {
      const s = this.seekers[i];
      if (s.wait > 0) s.wait -= dt;
      else {
        s.life -= dt;
        if (s.target && !s.target.alive) s.target = this.targets(ART.talisman.range)[0] ?? null;
        if (s.target) { const v = s.vel.length(); s.vel.lerp(s.target.center(this.p).sub(s.pos).normalize().multiplyScalar(v * 1.012), 1 - Math.exp(-ART.talisman.turn * dt)); }
        s.pos.addScaledVector(s.vel, dt);
      }
      const yaw = Math.atan2(s.vel.x, s.vel.z);
      s.paper?.set(s.pos, yaw, Math.sin(s.life * 14) * 0.25);
      if (s.sword >= 0) spells.pose(s.sword, s.pos, s.vel, s.wait > 0 ? 0.7 : 0.85);
      vfx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0.3, 0, s.color, s.drain ? 0.17 : 0.06, s.drain ? 0.5 : 0.35, 0, 1, true, 1.5);
      if (s.drain) vfx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, WISP, 0.1, 0.12, 0, 1, true, 1);
      const near = s.target && s.pos.distanceTo(s.target.center(this.p)) < s.target.radius + 0.45;
      if (!near && s.life > 0 && s.pos.y > collision.heightAt(s.pos.x, s.pos.z) + 0.05) continue;
      this.seekers.splice(i, 1);
      this.kill(s);
      vfx.sparks(s.pos, s.color, s.blast ? 22 : 12, 7);
      vfx.impact(s.pos, s.color, s.blast ? 2.2 : 1.3, this.ctx.engine.camera, 0.2);
      if (s.blast) {
        vfx.ring(s.pos.x, collision.heightAt(s.pos.x, s.pos.z), s.pos.z, s.blast * 1.3, s.color, 0.4);
        spells.dome(s.pos.x, s.pos.y, s.pos.z, s.blast * 0.8, s.color, 0.3);
        vfx.flashLight(s.pos.x, s.pos.y, s.pos.z, s.color, 22);
        this.ctx.sound('slam', s.pos, 0.5);
        combat.blast(player, s.pos.x, s.pos.z, s.blast, s.spec, s.mul);
      } else if (near && s.target) { const was = s.target.hp; combat.strike(player, s.target, s.spec, s.mul, s.pos.clone()); if (s.drain) this.drink((was - s.target.hp) * s.drain); }
    }
  }
  private tickField(f: Field, dt: number): boolean {
    const { spells, combat, player, collision, vfx, cam } = this.ctx, y = collision.heightAt(f.x, f.z);
    f.t += dt;
    const end = f.t >= f.time;
    if (f.kind === 'array') {
      const a = ART.array, open = clamp01(f.t / 0.5), shut = clamp01((f.t - f.time + 0.35) / 0.35) ** 2;
      f.swords.forEach((id, i) => {
        const outer = i % 3 !== 0, n = outer ? a.swords * 2 / 3 : a.swords / 3, k = outer ? i - Math.floor(i / 3) - 1 : i / 3, w = (k / n) * TAU + f.t * (outer ? 2.6 : -4), r = a.radius * (outer ? 0.92 : 0.5) * (1 - shut * 0.8);
        this.p.set(f.x + Math.cos(w) * r, y + (outer ? 0.25 : 1.9) + open * 0.5 + shut * 2.4 + Math.sin(f.t * 3 + i) * 0.12, f.z + Math.sin(w) * r);
        // Vòng ngoài dựng mũi lên trời, vòng trong chĩa vào tâm
        if (outer) this.q.set(Math.cos(w) * 0.25, 1 - shut * 2, Math.sin(w) * 0.25); else this.q.set(f.x - this.p.x, -0.6, f.z - this.p.z);
        spells.pose(id, this.p, this.q, open * (outer ? 1.15 : 0.9));
      });
    }
    if ((f.tick -= dt) <= 0) {
      if (f.kind === 'array') {
        f.tick = ART.array.tick;
        combat.blast(player, f.x, f.z, f.radius, S.array, ART.array.damage * player.powerOf('array'));
        this.ctx.sound('slash', new THREE.Vector3(f.x, y, f.z), 0.5, f.n++ % 3);
        const o = disc(f.radius * 0.7);
        spells.pillar(f.x + o[0], y, f.z + o[1], 0.35, 3.4, f.color, 0.35);
      } else {
        const a = ART.domain, foes = this.ctx.enemies.filter((e) => e.alive && Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < f.radius);
        f.tick = a.interval;
        const e = foes[f.n++ % Math.max(1, foes.length)], w = Math.random() * TAU, o = disc(f.radius * 0.8);
        const to = e ? e.center(new THREE.Vector3()) : new THREE.Vector3(f.x + o[0], collision.heightAt(f.x + o[0], f.z + o[1]), f.z + o[1]), from = new THREE.Vector3(to.x + Math.cos(w) * 4.5, to.y + 2 + Math.random() * 3, to.z + Math.sin(w) * 4.5);
        spells.sigil(from.clone(), Math.atan2(to.x - from.x, to.z - from.z), 0.7, VOID, 0.5);
        spells.launch(-1, from, to, 0.16, VOID, (p) => { vfx.sparks(p, VOID, 9, 6); this.ctx.sound('swordFall', p, 0.5); if (e?.alive) combat.strike(player, e, S.domain, a.damage * player.powerOf('domain'), p); }, 0.14);
      }
    }
    if (!end) return true;
    if (f.kind === 'array') {
      combat.shockwave(f.x, f.z, f.radius, f.color, 0.7);
      spells.pillar(f.x, y, f.z, f.radius * 0.8, 10, f.color, 0.7);
      this.ctx.sound('execute', undefined, 0.6);
      cam.shake(0.5);
      combat.blast(player, f.x, f.z, f.radius, S.burst, ART.array.burst * player.powerOf('array'));
    }
    this.close(f);
    return false;
  }
  private tickGuard(dt: number): void {
    const g = this.guard;
    if (!g) return;
    const { player, spells, combat, projectiles, vfx } = this.ctx, m = MOVE.swordShield, y = player.pos.y + player.liftY;
    g.t -= dt;
    g.dome.set(player.pos.x, y + 0.9, player.pos.z);
    g.swords.forEach((id, i) => {
      const w = (i / g.swords.length) * TAU + g.t * -3.6;
      this.p.set(player.pos.x + Math.cos(w) * m.radius, y + 0.75 + Math.sin(g.t * 3 + i * 1.3) * 0.22, player.pos.z + Math.sin(w) * m.radius);
      spells.pose(id, this.p, this.q.set(Math.sin(w), -0.15, -Math.cos(w)), 0.72);
    });
    const blocked = projectiles.deflect(player.pos.x, player.pos.z, m.radius + 0.3);
    if (blocked) { vfx.sparks(blocked, this.color, 16, 6); this.ctx.sound('block', blocked); }
    if ((g.tick -= dt) <= 0) { g.tick = m.tick; combat.blast(player, player.pos.x, player.pos.z, m.radius + 0.5, S.shield, m.damage * player.powerOf('swords')); }
    if (g.t > 0 && player.alive) return;
    g.swords.forEach((i) => spells.drop(i));
    g.dome.end();
    this.guard = null;
  }
}
/** Điểm ngẫu nhiên trong vòng tròn bán kính r. */
function disc(r: number): [number, number] { const a = Math.random() * TAU, k = Math.sqrt(Math.random()) * r; return [Math.cos(a) * k, Math.sin(a) * k]; }
