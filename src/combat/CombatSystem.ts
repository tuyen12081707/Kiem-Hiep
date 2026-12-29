import * as THREE from 'three';
import { COUNTER, COMBAT, ELEMENT_INFO } from '../core/balance';
import type { Element, HitOutcome, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { RemoteFoe } from '../entities/RemoteFoe';
import { PK } from '../net/wire';
import type { GameContext } from '../game/context';
import { classifyHit, computeDamage, elementMultiplier, sweptBladeHits } from './formulas';

const GOLD = new THREE.Color(1, 0.72, 0.25), WHITE = new THREE.Color(1, 0.95, 0.85), BLOOD = new THREE.Color(0.9, 0.08, 0.05), STEEL = new THREE.Color(0.8, 0.9, 1);

/** Phân xử mọi cú va chạm: quét lưỡi kiếm, AoE, gạt/đỡ/né, thế, khắc hệ, hit-stop và rung màn hình. */
export class CombatSystem {
  private readonly point = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  constructor(private readonly ctx: GameContext) {}

  private foes(a: Actor): Actor[] { return a.team === 'player' ? this.ctx.enemies : [this.ctx.player]; }

  /** Kiểm tra hitbox cận chiến cho mọi đòn đang ở khung sát thương. */
  update(): void {
    this.sweep(this.ctx.player);
    for (const e of [...this.ctx.enemies]) this.sweep(e);
  }
  private sweep(a: Actor): void {
    const atk = a.attack;
    // Đòn của người chơi khác chỉ để nhìn, sát thương thật đi qua Duel.receive
    if (a.remote) return;
    if (!atk || atk.phase !== 'active' || atk.def.damage <= 0 || !a.alive) return;
    if (atk.def.aoe) {
      if (!atk.fired) { atk.fired = true; this.areaAttack(a, atk.def.aoe.radius, atk.def.aoe.forward); }
      return;
    }
    if (atk.def.projectile) return;
    for (const f of this.foes(a)) {
      if (!f.alive || atk.hit.has(f)) continue;
      const y0 = f.pos.y + f.liftY + 0.15, y1 = f.pos.y + f.liftY + f.height * 0.92;
      for (const h of atk.hands) {
        const s = a.blades[h];
        if (!sweptBladeHits(s.b0, s.t0, s.b1, s.t1, atk.def.bladeRadius, f.pos.x, f.pos.z, y0, y1, f.radius + (f.remote ? PK.grip : 0))) continue;
        // Không cho chém xuyên qua tường hay tượng
        if (!this.ctx.collision.lineClear(a.pos.x, a.pos.z, f.pos.x, f.pos.z)) break;
        atk.hit.add(f);
        this.point.set((s.t1.x + f.pos.x) / 2, Math.min(y1, Math.max(y0, (s.t1.y + s.b1.y) / 2)), (s.t1.z + f.pos.z) / 2);
        if (atk.def.id === 'execute') this.execute(f as Enemy, this.point);
        else {
          const { player, skills } = this.ctx, mine = a === player, first = atk.hit.size === 1, k = mine ? skills.arms.swing(atk.def, f) : 1;
          if (this.strike(a, f, { ...atk.def, ranged: false }, atk.def.damage * k, this.point) === 'hit' && mine) { skills.arts.onMeleeHit(f); skills.arms.onMelee(atk.def, first); }
        }
        break;
      }
    }
  }
  private areaAttack(a: Actor, radius: number, forward: number): void {
    const x = a.pos.x + Math.sin(a.yaw) * forward, z = a.pos.z + Math.cos(a.yaw) * forward, atk = a.attack;
    this.shockwave(x, z, radius, a.element === 'hoa' ? BLOOD : GOLD, 0.9);
    this.ctx.sound('slam', a.pos);
    if (atk) this.blast(a, x, z, radius, { ...atk.def, ranged: false }, atk.def.damage);
  }
  shockwave(x: number, z: number, radius: number, color: THREE.Color, shake: number): void {
    const y = this.ctx.collision.heightAt(x, z);
    this.ctx.vfx.ring(x, y, z, radius * 1.25, color, 0.55);
    this.ctx.vfx.dust(x, y, z, 22, radius * 1.5, DIRT, 0.55);
    this.ctx.vfx.flashLight(x, y + 1.2, z, color, 60);
    const d = Math.hypot(this.ctx.player.pos.x - x, this.ctx.player.pos.z - z);
    this.ctx.cam.shake(shake * Math.max(0, 1 - d / 16));
  }
  /** Sát thương vùng tròn sát mặt đất: nhảy đủ cao thì tránh được. */
  blast(src: Actor, x: number, z: number, radius: number, spec: StrikeSpec, mul: number): void {
    const y = this.ctx.collision.heightAt(x, z);
    for (const f of [...this.foes(src)]) {
      if (!f.alive || Math.hypot(f.pos.x - x, f.pos.z - z) > radius + f.radius || f.pos.y + (f.team === 'player' ? f.liftY : 0) - y > 1.5) continue;
      this.strike(src, f, spec, mul, f.center(this.point));
    }
  }

  strike(src: Actor, tgt: Actor, spec: StrikeSpec, mul: number, point: THREE.Vector3, element: Element = spec.element ?? src.element): HitOutcome {
    if (!tgt.alive) return 'immune';
    const { duel } = this.ctx;
    // Tỷ thí: đòn của người khác chỉ tính khi chính họ gửi tới, đòn của mình thì gửi sang máy họ
    if (src.remote && !duel?.applying) return 'evade';
    if (tgt.remote) return duel && src === this.ctx.player ? duel.attack(tgt as RemoteFoe, spec, mul, point, element) : 'immune';
    const { vfx, engine, cam, events, player } = this.ctx;
    const g = tgt.guardInfo(src.pos);
    const outcome = classifyHit({ ...g, kind: spec.kind });
    const involvesPlayer = src === player || tgt === player;
    const elemColor = new THREE.Color(ELEMENT_INFO[element].color);
    if (outcome === 'evade') {
      if (tgt === player) player.onEvade(src);
      return outcome;
    }
    if (outcome === 'parry') {
      vfx.sparks(point, GOLD, 26, 7, 0.06);
      vfx.sparks(point, WHITE, 10, 4, 0.05);
      vfx.impact(point, GOLD, 1.7, engine.camera, 0.2);
      vfx.flashLight(point.x, point.y, point.z, GOLD, 16);
      this.ctx.sound('parry', point);
      engine.hitStop(0.085);
      engine.slowMotion(0.16, 0.45);
      cam.shake(0.32);
      cam.kick(-3);
      player.onParry(src);
      player.openCounter(COUNTER.parry);
      if (src.addPosture((spec.ranged ? COMBAT.parryRangedPosture : COMBAT.parryPosture) * (spec.kind === 'heavy' ? 1.35 : 1))) src.onBroken();
      events.emit('parry', null);
      events.emit('damage', { pos: point.clone(), amount: 0, multiplier: 1, toPlayer: true, outcome, critical: false });
      return outcome;
    }
    const edge = src === player ? player.strikeBonus(element) : null;
    const base = Math.round((edge?.mul ?? 1) * computeDamage({ attack: src.attackPower, multiplier: mul, attackerElement: element, defenderElement: tgt.element, defenderBroken: tgt.brokenT > 0 }));
    const em = elementMultiplier(element, tgt.element);
    if (outcome === 'block') {
      const heavy = spec.kind === 'heavy';
      const chip = Math.max(1, Math.round(base * (heavy ? COMBAT.heavyBlockChip : COMBAT.blockChip)));
      vfx.sparks(point, STEEL, 12, 4.5, 0.05);
      vfx.impact(point, STEEL, 0.9, engine.camera, 0.14);
      this.ctx.sound('block', point);
      engine.hitStop(0.035);
      cam.shake(heavy ? 0.4 : 0.16);
      this.shove(src, tgt, spec.knockback * 0.7);
      const taken = this.damage(tgt, chip, src);
      events.emit('damage', { pos: point.clone(), amount: tgt === player ? taken : chip, multiplier: em, toPlayer: tgt === player, outcome, critical: false });
      if (tgt.alive && tgt.addPosture(spec.posture * (heavy ? COMBAT.heavyBlockPosture : 1))) {
        this.ctx.sound('guardBreak', point);
        cam.shake(0.5);
        tgt.onBroken();
        return 'guardBreak';
      }
      if (tgt === player) player.openCounter(COUNTER.block);
      return outcome;
    }
    // Trúng đòn
    const heavy = spec.kind !== 'normal' || mul >= 1.6;
    vfx.sparks(point, tgt === player ? BLOOD : elemColor, heavy ? 22 : 12, heavy ? 7 : 5, 0.055);
    vfx.impact(point, tgt === player ? BLOOD : elemColor, heavy ? 1.8 : 1.15, engine.camera, 0.17);
    if (heavy) vfx.flashLight(point.x, point.y, point.z, elemColor, 26);
    this.ctx.sound(heavy ? 'hitHeavy' : 'hit', point);
    tgt.rig.flash.value.copy(tgt === player ? BLOOD : WHITE).multiplyScalar(tgt === player ? 0.4 : 0.1);
    if (involvesPlayer) {
      engine.hitStop(spec.hitStop);
      cam.shake(tgt === player ? (heavy ? 0.62 : 0.42) : heavy ? 0.34 : 0.13);
    }
    if (tgt === player) engine.hurtFlash(heavy ? 0.8 : 0.5);
    this.shove(src, tgt, spec.knockback);
    const taken = this.damage(tgt, base, src);
    events.emit('damage', { pos: point.clone(), amount: tgt === player ? taken : base, multiplier: em, toPlayer: tgt === player, outcome, critical: tgt.brokenT > 0 || edge?.crit === true });
    if (edge && spec.leech && player.alive) player.hp = Math.min(player.maxHp, player.hp + Math.min(player.maxHp * 0.06, base * spec.leech));
    if (edge && (!spec.ranged || spec.basic) && player.alive) {
      if (player.mods.leech) player.hp = Math.min(player.maxHp, player.hp + base * player.mods.leech);
      if (edge.crit) this.ctx.skills.arts.onCrit();
    }
    if (tgt === player && src !== player && src.alive && player.mods.reflect) {
      const back = Math.max(1, Math.round(base * player.mods.reflect));
      vfx.sparks(src.center(this.tmp), GOLD, 10, 5, 0.05);
      if (src.remote) duel?.raw(src as RemoteFoe, 'r', back); else this.damage(src, back, player);
      events.emit('damage', { pos: src.center(), amount: back, multiplier: 1, toPlayer: false, outcome: 'hit', critical: false });
    }
    if (tgt.alive) {
      if (src === player) player.gainMp(spec.basic ? player.mpOnHit * spec.basic : spec.ranged ? 0 : player.mpOnHit);
      if (tgt.addPosture(spec.posture * (em > 1 ? 1.25 : 1))) tgt.onBroken();
      else tgt.onHurt(src.pos, base, heavy);
    }
    return outcome;
  }
  private shove(src: Actor, tgt: Actor, k: number): void {
    const mass = tgt.team === 'enemy' && (tgt as Enemy).def.boss ? 0.22 : 1;
    this.tmp.set(tgt.pos.x - src.pos.x, 0, tgt.pos.z - src.pos.z);
    if (this.tmp.lengthSq() < 1e-4) this.tmp.set(Math.sin(src.yaw), 0, Math.cos(src.yaw));
    tgt.push.addScaledVector(this.tmp.normalize(), k * mass * 1.5);
  }
  /** Sát thương thẳng, không qua đỡ hay né. */
  hurt(tgt: Actor, amount: number, src: Actor): number { return this.damage(tgt, amount, src); }
  /** Trả về lượng máu thật sự mất, sau khi hộ thể hoặc giới hạn riêng của từng nhân vật đã chặn bớt. */
  private damage(tgt: Actor, amount: number, src: Actor): number {
    // Thành viên trong đội: máu của quái do trưởng đội giữ, mình chỉ báo đã đánh bao nhiêu
    if (tgt.team === 'enemy' && this.ctx.cave?.guest) return this.ctx.cave.hit(tgt as Enemy, amount);
    const taken = tgt.limitDamage(amount, src);
    if (tgt.team === 'enemy' && src === this.ctx.player) this.ctx.cave?.count(tgt as Enemy, taken);
    tgt.hp = Math.max(0, tgt.hp - taken);
    if (tgt.hp > 0) return Math.max(0, taken);
    tgt.alive = false;
    tgt.attack = null;
    this.shove(src, tgt, 4);
    tgt.onDeath();
    return taken;
  }

  /** Phá Thế: đòn kết liễu lên kẻ địch đã gãy thế. */
  private execute(e: Enemy, point: THREE.Vector3): void {
    const { vfx, engine, cam, events, player } = this.ctx;
    const boss = e.def.boss, far = e.remote ? Math.round(player.attackPower * PK.execute) : 0;
    const amount = far || (boss ? Math.round(e.maxHp * COMBAT.executeBossFraction + player.attackPower * 2) : Math.max(e.hp, Math.round(player.attackPower * COMBAT.executeDamage)));
    const c = new THREE.Color(ELEMENT_INFO[player.element].color);
    vfx.sparks(point, BLOOD, 46, 9, 0.075);
    vfx.sparks(point, c, 30, 8, 0.06);
    vfx.impact(point, c, 3.4, engine.camera, 0.34);
    vfx.flashLight(point.x, point.y, point.z, c, 90);
    vfx.ring(e.pos.x, e.pos.y, e.pos.z, 3.6, c, 0.6);
    this.ctx.sound('execute', point);
    engine.hitStop(0.17);
    engine.slowMotion(0.45, 0.32);
    cam.shake(0.75);
    cam.kick(-9);
    e.rig.flash.value.setRGB(1.6, 1.4, 1.2);
    if (far) { this.ctx.duel?.raw(e as RemoteFoe, 'x', far); return; }
    this.damage(e, amount, player);
    events.emit('damage', { pos: point.clone(), amount, multiplier: 1, toPlayer: false, outcome: 'hit', critical: true });
    if (e.alive) e.recoverFromBroken();
  }
}
const DIRT = new THREE.Color(0.36, 0.31, 0.25);
