import * as THREE from 'three';
import { shotShare } from '../core/arms';
import { artText, ARMS_COMBO, CANCEL, DASH, SKILL_IDS, SKILLS, SWORDS, WAVE } from '../core/balance';
import { clamp01, distToSegment, TAU } from '../core/math';
import type { ArtId, AttackDef, ProjectileSpec, SkillId, StrikeSpec } from '../core/types';
import { ArtSystem, hotColor } from './ArtSystem';
import { ArmsArts } from './ArmsArts';
import { HeroArts } from './HeroArts';
import { Companions } from './Companions';
import { MoveSystem } from './MoveSystem';
import type { Actor } from '../entities/Actor';
import type { GameContext } from '../game/context';

const WAVE_SPEC: StrikeSpec = { id: 'wave', kind: 'normal', damage: WAVE.damage, posture: WAVE.posture, knockback: WAVE.knockback, hitStop: 0.07, ranged: true };
const DASH_SPEC: StrikeSpec = { id: 'dash', kind: 'normal', damage: DASH.damage, posture: DASH.posture, knockback: 0.5, hitStop: 0.03, ranged: true };
const RAIN_SPEC: StrikeSpec = { id: 'swords', kind: 'normal', damage: SWORDS.damage, posture: SWORDS.posture, knockback: 0.8, hitStop: 0.022, ranged: true };

/** Tuyệt kỹ của người chơi, hồi chiêu và nội lực. Thần thông nằm ở ArtSystem, biến chiêu ở MoveSystem. */
export class SkillSystem {
  readonly cooldowns: Record<SkillId, number> = Object.fromEntries(SKILL_IDS.map((id) => [id, 0])) as Record<SkillId, number>;
  readonly moves: MoveSystem;
  readonly arts: ArtSystem;
  readonly aides: Companions;
  /** Lối đánh riêng của binh khí đang cầm. */ readonly arms: ArmsArts;
  /** Chiêu Q riêng của từng nhân vật. */ readonly hero: HeroArts;
  private comboIndex = 0;
  private chain = 0;
  private comboTimer = 0;
  private queued = false;
  private waveDelay = -1;
  private dash: { t: number; yaw: number; hit: Set<Actor>; moved: number; ghostT: number } | null = null;
  private orbit: { t: number; ids: number[]; launched: number } | null = null;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  constructor(private readonly ctx: GameContext) { this.moves = new MoveSystem(ctx); this.arts = new ArtSystem(ctx); this.aides = new Companions(ctx, ctx.engine.scene); this.arms = new ArmsArts(ctx, this.arts.kit); this.hero = new HeroArts(ctx, this.arts.kit, this.arms); }

  reset(): void {
    for (const id of SKILL_IDS) this.cooldowns[id] = 0;
    this.comboIndex = this.chain = 0; this.queued = false; this.waveDelay = -1; this.dash = null; this.dropOrbit(); this.moves.reset(); this.arts.reset(); this.aides.reset(); this.arms.reset(); this.hero.reset(); this.ctx.player.rig.setGlow(0);
  }
  get dashing(): boolean { return this.dash !== null || this.arms.rushing; }
  /** Đã phóng chiêu xong, phần động tác còn lại hủy được bằng nhảy, né hay đòn khác. */
  get cancelable(): boolean { return !this.dashing && this.waveDelay < 0 && !this.moves.busy && !this.arts.busy && !this.hero.listening && (!this.orbit || this.orbit.launched > 0); }
  /** Số nhát liên hoàn vừa ra liền nhau. */
  get comboHits(): number { return this.comboTimer > 0 ? this.chain : 0; }
  /** Đang có nhát kế tiếp chờ nối. */
  get chaining(): boolean { return this.queued; }
  unlocked(id: SkillId): boolean { return this.ctx.player.ready(id); }
  private get hot(): THREE.Color { return hotColor(this.ctx.player.element); }

  /** Kiểm tra mở khóa, hồi chiêu, nội lực; trừ chi phí nếu dùng được. */
  private pay(id: SkillId): boolean {
    const s = SKILLS[id], { player, events } = this.ctx, name = artText(player.arms, id).name;
    const fail = (text: string): boolean => { events.emit('notice', { text, tone: 'warn' }); this.ctx.sound('deny'); return false; };
    if (!this.unlocked(id)) return fail(player.skills.has(id) ? `Chưa mang theo ${name} — chọn trong bảng tu luyện (C)` : `Chưa lĩnh ngộ ${name} — đả tọa (C) để mở khóa`);
    if (this.cooldowns[id] > 0) return false;
    const cost = s.mp * player.costMul;
    if (player.mp < cost) return fail('Nội lực không đủ');
    player.mp -= cost;
    this.cooldowns[id] = s.cooldown * player.hasteOf(id);
    events.emit('skill', { id, name, element: player.element });
    return true;
  }

  // 1. Liên Hoàn Tam Kiếm
  combo(): void {
    const { player } = this.ctx, a = player.attack;
    if (a) { this.queued = true; return; }
    this.startCombo(this.comboTimer > 0 ? this.comboIndex : 0);
  }
  /** Né xong bắn ngay nhát mạnh: phần thưởng của người đánh xa thay cho nhát đâm trả sau khi né. */
  snap(): void { this.queued = false; this.startCombo(2); }
  private startCombo(i: number): void {
    const { player } = this.ctx, arms = player.arms, list = ARMS_COMBO[arms.id], def = list[i];
    this.queued = false;
    this.mark = player.aimAssist(arms.shots ? arms.range + 4 : 4.6);
    player.startAttack(def, player.attackSpeed * arms.speed * this.arms.haste);
    this.comboIndex = (i + 1) % list.length;
    this.chain = this.comboTimer > 0 ? this.chain + 1 : 1;
    this.comboTimer = CANCEL.comboHold;
    if (!arms.shots) this.ctx.sound(i === 2 ? 'slashHeavy' : 'slash', player.pos, 0.9, i);
    if (i === 2) this.ctx.events.emit('skill', { id: 'combo', name: arms.arts.combo.name, element: player.element });
  }
  /** Mục tiêu đã ngắm khi ra nhát. */
  private mark: Actor | null = null;
  /** Tới khung ra đòn của binh khí đánh xa: bắn chùm tia của nhát này. */
  loose(def: AttackDef): void {
    const p = def.projectile, { cam } = this.ctx;
    if (!p) return;
    const pull = this.arms.release(def);
    if (pull) { this.scatter(pull.shot, { id: def.id, kind: def.kind, damage: pull.damage, posture: pull.posture, knockback: 2, hitStop: 0.06, ranged: true, basic: 1 }, pull.damage); return; }
    const spec: StrikeSpec = { id: def.id, kind: def.kind, damage: def.damage, posture: def.posture * shotShare(p.count), knockback: def.knockback * 0.5, hitStop: p.count > 1 ? 0.018 : 0.035, ranged: true, basic: 1 / p.count };
    this.scatter(p, spec, def.damage * shotShare(p.count));
    if (def.id.startsWith('combo3')) cam.kick(3);
  }
  /** Chọn mục tiêu cho loạt bắn sắp tới, và quay mặt theo mục tiêu đó. */
  takeAim(range: number, toward?: number): void { this.mark = this.ctx.player.aimAssist(range, toward); }
  keepAim(): void { const { player } = this.ctx; if (this.mark?.alive) player.yaw = player.yawTo(this.mark.pos); else this.mark = player.aimAssist(player.arms.range + 4, this.ctx.cam.yaw); }
  /** Bắn một chùm về phía đã ngắm, tự bù độ cao và quay theo địch vừa chạy. */
  scatter(p: ProjectileSpec, spec: StrikeSpec, mul: number): void {
    const { player, projectiles, vfx } = this.ctx, foe = this.mark?.alive ? this.mark : null;
    if (foe) player.yaw = player.yawTo(foe.pos);
    const y = player.pos.y + player.liftY + (p.type === 'crescent' ? 1.05 : 1.3), far = foe ? Math.max(1, player.distTo(foe.pos)) : 1, pitch = foe && p.type !== 'crescent' ? Math.max(-0.7, Math.min(0.7, Math.atan2(foe.center(this.p).y - y, far))) : 0;
    // Mỗi lượt ném chỉ một thanh cắm lại, để mặt đất không đầy đao
    const mid = p.count >> 1;
    for (let i = 0; i < p.count; i++) {
      const yaw = player.yaw + (p.count > 1 ? (i / (p.count - 1) - 0.5) * p.spread : 0), from = new THREE.Vector3(player.pos.x + Math.sin(yaw) * 0.7, y, player.pos.z + Math.cos(yaw) * 0.7);
      projectiles.fire({ type: p.type, src: player, from, yaw, pitch, speed: p.speed, life: p.life, radius: p.radius, spec, mul, color: this.hot, turn: p.turn, pierce: p.pierce, aim: foe, onEnd: p.type === 'knife' && i === mid ? (at) => this.arms.dropKnife(at) : undefined });
    }
    vfx.sparks(this.p.set(player.pos.x + Math.sin(player.yaw) * 0.8, y, player.pos.z + Math.cos(player.yaw) * 0.8), this.hot, 6, 4, 0.04);
    this.ctx.sound(p.type === 'arrow' ? 'bow' : p.type === 'orb' ? 'wave' : 'slash', undefined, p.type === 'orb' ? 0.45 : 0.85);
  }
  tryChain(): void {
    const { player } = this.ctx, a = player.attack;
    if (!this.queued || !a || a.phase !== 'recovery' || !a.def.id.startsWith('combo')) return;
    if (a.def.id.startsWith('combo3') && a.t < a.windup + a.active + a.recovery * 0.3) return;
    player.attack = null;
    this.startCombo(this.comboIndex);
  }
  clearQueue(): void { this.queued = false; }

  /** Kết chuỗi: Khai Thiên Trảm dùng hết số nhát đã tích. */
  spendCombo(): void { this.chain = 0; this.comboIndex = 0; this.queued = false; }

  // 2. Kiếm Khí Tung Hoành
  wave(): boolean {
    if (!this.pay('wave')) return false;
    const { player } = this.ctx;
    this.arms.spendIntent();
    if (this.hero.cast()) return true;
    if (!player.arms.wave.shot) { this.arms.flurry(); return true; }
    this.mark = player.aimAssist(16);
    player.beginCast(0.52);
    player.rig.play(player.arms.shots ? player.arms.clips[2] : 'waveCast', 0.16, 0.12, 0.24);
    player.rig.setGlow(3);
    this.waveDelay = 0.17;
    return true;
  }
  private releaseWave(): void {
    const { player, vfx, cam } = this.ctx;
    const from = new THREE.Vector3(player.pos.x + Math.sin(player.yaw) * 0.8, player.pos.y + 1.05, player.pos.z + Math.cos(player.yaw) * 0.8);
    const w = player.arms.wave;
    if (!w.shot) return;
    this.scatter(w.shot, w.shot.count > 1 ? { ...WAVE_SPEC, posture: WAVE.posture * w.share, knockback: WAVE.knockback * w.share, hitStop: 0.03 } : { ...WAVE_SPEC, posture: WAVE.posture * w.share }, WAVE.damage * w.share * player.powerOf('wave'));
    this.ctx.spells.sigil(from, player.yaw, 0.95, this.hot, 0.4);
    vfx.sparks(from, this.hot, 16, 6);
    vfx.flashLight(from.x, from.y, from.z, this.hot, 26);
    vfx.dust(from.x, player.pos.y, from.z, 10, 2.2, DUSTY, 0.3);
    if (!player.arms.shots) this.ctx.spells.show('wave', player.pos.x, player.pos.z, player.yaw);
    // Tên xuyên mây: đi tới đâu mây vỡ thành vòng tới đó
    if (player.arms.id === 'cung') { const yaw = player.yaw, c = this.hot; for (let i = 1; i < 4; i++) this.arts.kit.after(i * 0.085, () => this.ctx.spells.sigil(new THREE.Vector3(from.x + Math.sin(yaw) * i * 2.6, from.y + 0.2, from.z + Math.cos(yaw) * i * 2.6), yaw, 0.75 + i * 0.35, c, 0.42)); }
    this.ctx.sound('wave');
    cam.shake(0.24);
    cam.kick(4);
    player.rig.setGlow(0);
  }

  // 3. Lăng Ba Vi Bộ
  /** Trả về thời gian bận, 0 nếu chưa dùng được. `aimed`: người chơi đang giữ một hướng. */
  startDash(yaw: number, aimed: boolean): number {
    if (!this.pay('dash')) return 0;
    const own = this.arms.dash(yaw, aimed);
    if (own) return own;
    const { player, vfx, engine, cam } = this.ctx;
    player.cancelAttack();
    player.invuln = Math.max(player.invuln, DASH.iframes);
    player.yaw = yaw;
    player.rig.playFor('dash', DASH.time + 0.16);
    this.dash = { t: 0, yaw, hit: new Set(), moved: 0, ghostT: 0 };
    vfx.ghost(player.rig, this.hot, 0.6);
    vfx.ring(player.pos.x, player.pos.y, player.pos.z, 1.6, this.hot, 0.35);
    vfx.dust(player.pos.x, player.pos.y, player.pos.z, 8, 1.6, DUSTY, 0.3);
    this.ctx.sound('dash');
    engine.rushBlur(0.9);
    cam.kick(9);
    return DASH.time;
  }
  private tickDash(dt: number): void {
    const d = this.dash;
    if (!d) return;
    const { player, vfx, enemies, combat } = this.ctx;
    d.t += dt;
    const k = clamp01(d.t / DASH.time), want = DASH.distance * (1 - (1 - k) ** 2), step = want - d.moved;
    d.moved = want;
    const x0 = player.pos.x, z0 = player.pos.z;
    // Xuyên qua kẻ địch, nhưng vẫn bị tường và mép vực chặn lại
    player.moveBy(Math.sin(d.yaw) * step, Math.cos(d.yaw) * step);
    for (const e of [...enemies]) {
      if (!e.alive || d.hit.has(e) || distToSegment(e.pos.x, e.pos.z, x0, z0, player.pos.x, player.pos.z) > DASH.width * 0.5 + e.radius) continue;
      d.hit.add(e);
      combat.strike(player, e, DASH_SPEC, DASH.damage * player.powerOf('dash'), e.center(new THREE.Vector3()));
    }
    d.ghostT -= dt;
    if (d.ghostT <= 0) { d.ghostT = 0.032; vfx.ghost(player.rig, this.hot, 0.5); }
    vfx.aura(player.pos, this.hot, 3, 0.4, false);
    if (k >= 1) this.dash = null;
  }

  // 4. Vạn Kiếm Quy Tông
  swords(): boolean {
    if (!this.pay('swords')) return false;
    if (this.arms.ultimate()) return true;
    const { player, engine, spells, cam, world } = this.ctx, c = this.hot;
    player.beginCast(SWORDS.orbitTime + 0.35, true);
    player.rig.play('summon', SWORDS.orbitTime * 0.7, SWORDS.orbitTime * 0.45, 0.4);
    this.orbit = { t: 0, ids: Array.from({ length: SWORDS.show }, () => spells.take(c)), launched: 0 };
    spells.rune(player.pos.x, player.pos.z, 3.4, c, SWORDS.orbitTime + 0.7);
    this.ctx.sound('summon');
    this.ctx.sound('thunder', undefined, 0.75);
    world.flash(0.3);
    cam.pull(1.45, SWORDS.orbitTime + 0.9);
    engine.slowMotion(0.25, 0.6);
    cam.kick(12);
    return true;
  }
  private dropOrbit(): void { const o = this.orbit; if (o) for (let i = o.launched; i < o.ids.length; i++) this.ctx.spells.drop(o.ids[i]); this.orbit = null; }
  private tickOrbit(dt: number): void {
    const o = this.orbit;
    if (!o) return;
    const { player, spells, vfx } = this.ctx;
    o.t += dt;
    // Ba tầng cánh sen mở ra quanh thân, khép lại rồi cùng vút lên trời trước khi giáng xuống
    const n = o.ids.length, per = n / 3, k = o.t / SWORDS.orbitTime, open = 1 - (1 - clamp01(k / 0.35)) ** 3, up = clamp01((k - 0.72) / 0.28) ** 2;
    for (let i = o.launched; i < n; i++) {
      const ring = i % 3, j = Math.floor(i / 3), a = (j / per) * TAU + ring * 0.26 + o.t * (ring === 1 ? -3.2 : 3.6), r = (0.45 + open * (0.75 + ring * 0.62)) * (1 - up * 0.35), lean = (0.25 + ring * 0.4) * open * (1 - up);
      this.p.set(player.pos.x + Math.cos(a) * r, player.pos.y + 0.7 + (2 - ring) * 0.42 * open + up * 6 + Math.sin(o.t * 4 + i) * 0.05, player.pos.z + Math.sin(a) * r);
      this.q.set(Math.cos(a) * lean, 1, Math.sin(a) * lean);
      spells.pose(o.ids[i], this.p, this.q, 0.15 + 0.7 * open);
    }
    if (Math.random() < 0.7) vfx.aura(player.pos, this.hot, 2, 2, true);
    while (o.launched < n && o.t >= SWORDS.orbitTime + o.launched * SWORDS.interval * (SWORDS.count / n)) { this.launch(o.ids[o.launched], o.launched % (n / SWORDS.count) === 0); o.launched++; }
    if (o.launched >= n) this.orbit = null;
  }
  /** real: thanh kiếm gây sát thương, số còn lại chỉ để kín trời. */
  private launch(id: number, real: boolean): void {
    const { player, enemies, spells, collision, combat, vfx, cam } = this.ctx, c = this.hot;
    const near = enemies.filter((e) => e.alive && e.distTo(player.pos) < SWORDS.searchRadius);
    const lock = this.ctx.lockTarget;
    const t = lock && lock.alive && Math.random() < 0.55 ? lock : near.length ? near[Math.floor(Math.random() * near.length)] : null;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (t ? SWORDS.scatter * (real ? 1 : 2.4) : 4.5);
    const cx = t ? t.pos.x : player.pos.x + Math.sin(player.yaw) * 5, cz = t ? t.pos.z : player.pos.z + Math.cos(player.yaw) * 5;
    const to = new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
    to.y = collision.heightAt(to.x, to.z);
    const from = new THREE.Vector3(to.x + (player.pos.x - to.x) * 0.3, to.y + 11, to.z + (player.pos.z - to.z) * 0.3), mul = SWORDS.damage * player.powerOf('swords');
    spells.launch(id, from, to, SWORDS.fallTime, c, (p) => {
      vfx.sparks(p, c, real ? 10 : 4, 6);
      if (!real) return;
      vfx.ring(p.x, p.y, p.z, SWORDS.impactRadius, c, 0.42);
      spells.pillar(p.x, p.y, p.z, 0.5, 3.2, c, 0.3);
      vfx.flashLight(p.x, p.y + 0.6, p.z, c, 20);
      this.ctx.sound('swordFall', p);
      cam.shake(0.2);
      combat.blast(player, p.x, p.z, SWORDS.impactRadius, RAIN_SPEC, mul);
    }, 0.02);
  }

  /** Thần thông: phù, sét, kiếm trận, pháp tướng, đại thủ ấn, kiếm vực. */
  art(id: Exclude<ArtId, 'fly'>): boolean {
    if (!this.pay(id)) return false;
    this.arts.start(id);
    return true;
  }
  /** Trừ nội lực để cất cánh. */
  takeOff(): boolean { return this.pay('fly'); }

  update(dt: number): void {
    for (const id of SKILL_IDS) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.waveDelay > 0) { this.waveDelay -= dt; if (this.waveDelay <= 0) { this.waveDelay = -1; if (this.ctx.player.alive) this.releaseWave(); } }
    this.tickDash(dt);
    this.tickOrbit(dt);
    this.moves.update(dt);
    this.arts.update(dt);
    this.aides.update(dt);
    this.arms.update(dt);
    this.hero.update(dt);
  }
  /** Bị đánh gãy giữa lúc vận công thì kiếm khí chưa phóng sẽ tan. */
  interrupt(): void { this.ctx.player.rig.setGlow(0); this.waveDelay = -1; this.queued = false; this.moves.interrupt(); this.arts.interrupt(); this.arms.interrupt(); this.hero.interrupt(); }
}
const DUSTY = new THREE.Color(0.4, 0.42, 0.36);
