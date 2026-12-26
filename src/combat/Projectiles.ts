import * as THREE from 'three';
import type { Element, ProjectileSpec, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import { buildBolt, tint } from '../fx/bolts';
import { crescentGeometry, crescentMaterial } from '../fx/VfxSystem';
import type { GameContext } from '../game/context';
import { pbr } from '../engine/materials';
import { CollisionWorld } from '../world/Collision';

interface Shot {
  mesh: THREE.Object3D; type: ProjectileSpec['type']; active: boolean; turn: number; pierce: boolean; ghost: boolean; aim: Actor | null; color: THREE.Color;
  src: Actor; element: Element; spec: StrikeSpec; mul: number;
  pos: THREE.Vector3; prev: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; radius: number; hit: Set<Actor>; reflected: boolean; onEnd: ((p: THREE.Vector3) => void) | null;
}
export interface ShotOptions { type: ProjectileSpec['type']; /** Gọi một lần khi tia bay hết đường, chạm vật cản hoặc dừng lại ở mục tiêu. */ onEnd?: (p: THREE.Vector3) => void; /** Chỉ để nhìn, không chạm ai. */ ghost?: boolean; turn?: number; pierce?: boolean; aim?: Actor | null; src: Actor; from: THREE.Vector3; yaw: number; pitch?: number; speed: number; life: number; radius: number; spec: StrikeSpec; mul: number; color: THREE.Color }

/** Phi tiêu và sóng kiếm khí. Phi tiêu bị gạt sẽ bay ngược lại kẻ bắn. */
export class Projectiles {
  readonly shots: Shot[] = [];
  constructor(private readonly ctx: GameContext) {
    const dartGeo = new THREE.OctahedronGeometry(0.09).scale(0.55, 0.55, 3.2), ring = new THREE.TorusGeometry(0.07, 0.015, 6, 12).translate(0, 0, -0.28), cg = crescentGeometry();
    const steel = pbr({ color: 0xd9dfe6, metalness: 0.9, roughness: 0.25, emissive: 0xff4422, emissiveIntensity: 1.4 });
    const pool = Object.entries(POOL).flatMap(([type, n]) => Array.from({ length: n }, () => type as Shot['type']));
    for (const type of pool) {
      let mesh: THREE.Object3D;
      if (type === 'dart') { mesh = new THREE.Group(); mesh.add(new THREE.Mesh(dartGeo, steel), new THREE.Mesh(ring, steel)); }
      else if (type !== 'crescent') mesh = buildBolt(type);
      else {
        const mat = crescentMaterial(new THREE.Color());
        mesh = new THREE.Group();
        const a = new THREE.Mesh(cg, mat), b = new THREE.Mesh(cg, mat);
        b.scale.set(0.82, 1, 0.72); b.position.set(0, 0.05, -0.32);
        a.rotation.set(-0.7, 0, 0.3); b.rotation.set(-0.7, 0, 0.3);
        mesh.add(a, b);
      }
      mesh.visible = false;
      ctx.engine.scene.add(mesh);
      this.shots.push({ mesh, type, active: false, turn: 0, pierce: false, ghost: false, aim: null, color: new THREE.Color(), src: null as unknown as Actor, element: 'kim', spec: null as unknown as StrikeSpec, mul: 1, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, radius: 0.3, hit: new Set(), reflected: false, onEnd: null });
    }
  }
  fire(o: ShotOptions): void {
    const s = this.shots.find((x) => x.type === o.type && !x.active);
    if (!s) return;
    s.active = true; s.turn = o.turn ?? 0; s.pierce = o.pierce ?? false; s.ghost = o.ghost ?? false; s.aim = o.aim ?? null; s.color.copy(o.color); s.src = o.src; s.element = o.src.element; s.spec = o.spec; s.mul = o.mul;
    s.pos.copy(o.from); s.prev.copy(o.from);
    const cp = Math.cos(o.pitch ?? 0);
    s.vel.set(Math.sin(o.yaw) * cp, Math.sin(o.pitch ?? 0), Math.cos(o.yaw) * cp).multiplyScalar(o.speed);
    s.life = s.max = o.life; s.radius = o.radius; s.hit.clear(); s.reflected = false; s.onEnd = o.onEnd ?? null;
    s.mesh.visible = true;
    s.mesh.scale.setScalar(o.type === 'crescent' ? o.radius : o.type === 'orb' ? o.radius / 0.42 : o.pierce ? 1.7 : 1);
    if (BOLTS.has(o.type)) tint(s.mesh, o.color);
    if (o.type === 'crescent') {
      const u = ((s.mesh.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
      (u.uCol.value as THREE.Color).copy(o.color);
      u.uFade.value = 1;
    }
    this.orient(s);
  }
  private orient(s: Shot): void {
    s.mesh.position.copy(s.pos);
    s.mesh.rotation.set(-Math.asin(Math.max(-1, Math.min(1, s.vel.y / (s.vel.length() || 1)))), Math.atan2(s.vel.x, s.vel.z), 0, 'YXZ');
  }
  /** Chém rụng ám khí và kiếm khí của địch lọt vào vòng tròn. Trả về chỗ vừa chặn. */
  deflect(x: number, z: number, r: number, only?: Shot['type']): THREE.Vector3 | null {
    let at: THREE.Vector3 | null = null;
    for (const s of this.shots) if (s.active && s.src.team === 'enemy' && !s.reflected && (!only || s.type === only) && Math.hypot(s.pos.x - x, s.pos.z - z) < r) { at = s.pos.clone(); this.kill(s); }
    return at;
  }
  private kill(s: Shot, done = false): void { s.active = false; s.mesh.visible = false; const f = s.onEnd; s.onEnd = null; if (done) f?.(s.pos); }
  clear(): void { for (const s of this.shots) this.kill(s); }

  update(dt: number): void {
    const { ctx } = this;
    for (const s of this.shots) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.turn > 0) this.home(s, dt);
      s.prev.copy(s.pos);
      s.pos.addScaledVector(s.vel, dt);
      const ground = ctx.collision.heightAt(s.pos.x, s.pos.z);
      // Kiếm khí trườn theo địa hình, phi tiêu bay thẳng
      if (s.type === 'crescent') { s.pos.y += (ground + 1.05 - s.pos.y) * Math.min(1, dt * 12); }
      let blocked = s.life <= 0 || (s.type !== 'crescent' && s.pos.y < ground + 0.03);
      if (!blocked) for (const c of ctx.collision.near(s.pos.x, s.pos.z)) if (c.blocksCamera && CollisionWorld.penetration(c, s.pos.x, s.pos.z, 0.1) > 0) { blocked = true; break; }
      if (blocked) {
        if (s.life > 0 && !s.ghost) { ctx.vfx.sparks(s.pos, SPARK, 8, 3.5); ctx.sound('block', s.pos, 0.35); }
        this.kill(s, true);
        continue;
      }
      if (s.type === 'crescent') {
        ((s.mesh.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uFade.value = Math.min(1, s.life / (s.max * 0.3));
        const u = ((s.mesh.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uCol.value as THREE.Color, side = (Math.random() - 0.5) * 2 * s.radius, y = Math.atan2(s.vel.x, s.vel.z);
        ctx.vfx.particle(s.pos.x + Math.cos(y) * side, s.pos.y + (Math.random() - 0.5) * 0.5, s.pos.z - Math.sin(y) * side, 0, 0.6, 0, u, 0.05, 0.35, 0, 1, true, 1.6);
      } else if (s.type === 'orb') ctx.vfx.particle(s.pos.x + (Math.random() - 0.5) * 0.3, s.pos.y + (Math.random() - 0.5) * 0.3, s.pos.z + (Math.random() - 0.5) * 0.3, 0, 0.4, 0, s.color, 0.05, 0.4, 0, 1, true, 1.3);
      else if (s.type === 'dart' || s.pierce) ctx.vfx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, s.type === 'dart' ? SPARK : s.color, 0.035, s.pierce ? 0.35 : 0.16, 0, 0, true, 1);
      this.orient(s);
      if (s.ghost) continue;
      const targets: Actor[] = s.src.team === 'player' || s.reflected ? ctx.enemies : [ctx.player];
      for (const t of [...targets]) {
        if (!s.active || !t.alive || s.hit.has(t)) continue;
        if (Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z) > s.radius + t.radius) continue;
        const dy = s.pos.y - t.pos.y - t.liftY;
        if (dy < -0.5 || dy > t.height + 0.4) continue;
        s.hit.add(t);
        const src = s.reflected ? ctx.player : s.src;
        const out = ctx.combat.strike(src, t, s.spec, s.mul, s.pos.clone(), s.element);
        if (s.spec.basic && src === ctx.player && (out === 'hit' || out === 'guardBreak') && Math.random() < s.spec.basic) ctx.skills.arts.onMeleeHit(t);
        if (s.type === 'orb' && src === ctx.player && (out === 'hit' || out === 'guardBreak')) ctx.skills.arms.onOrb(t);
        if (s.type !== 'crescent') {
          if (out === 'parry' && s.src.team === 'enemy') {
            const back = s.src.center(new THREE.Vector3()).sub(s.pos).normalize();
            s.vel.copy(back).multiplyScalar(s.vel.length() * 1.35);
            s.reflected = true; s.mul *= 2.4; s.life = 1.4; s.hit.clear(); s.hit.add(ctx.player);
          } else if (out !== 'evade' && !s.pierce) this.kill(s, true);
        } else if (s.src.team === 'enemy' && out !== 'evade') this.kill(s);
      }
    }
  }
  /** Bẻ hướng bay về mục tiêu đã ngắm; mục tiêu ngã thì tìm kẻ gần nhất phía trước. */
  private home(s: Shot, dt: number): void {
    if (!s.aim?.alive) {
      s.aim = null; let best = 12;
      for (const e of this.ctx.enemies) { const d = Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z); if (e.alive && !s.hit.has(e) && d < best && (e.pos.x - s.pos.x) * s.vel.x + (e.pos.z - s.pos.z) * s.vel.z > 0) { best = d; s.aim = e; } }
      if (!s.aim) return;
    }
    const v = s.vel.length(), want = s.aim.center(this.to).sub(s.pos).normalize(), now = this.at.copy(s.vel).divideScalar(v || 1), a = now.angleTo(want);
    if (a > 1e-3) s.vel.copy(now.lerp(want, Math.min(1, (s.turn * dt) / a)).normalize()).multiplyScalar(v);
  }
  private readonly to = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  interpolate(alpha: number): void { for (const s of this.shots) if (s.active) s.mesh.position.lerpVectors(s.prev, s.pos, alpha); }
}
const SPARK = new THREE.Color(1, 0.5, 0.2), BOLTS = new Set<string>(['arrow', 'orb', 'knife']);
/** Dựng sẵn đủ cho một người đánh xa và vài người khác trong phòng. */
const POOL: Record<ProjectileSpec['type'], number> = { dart: 14, crescent: 16, arrow: 26, orb: 18, knife: 34 };
