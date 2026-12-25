import * as THREE from 'three';
import type { Element, StrikeSpec } from '../core/types';
import type { Actor } from '../entities/Actor';
import { crescentGeometry, crescentMaterial } from '../fx/VfxSystem';
import type { GameContext } from '../game/context';
import { pbr } from '../engine/materials';
import { CollisionWorld } from '../world/Collision';

interface Shot {
  mesh: THREE.Object3D; type: 'dart' | 'crescent'; active: boolean;
  src: Actor; element: Element; spec: StrikeSpec; mul: number;
  pos: THREE.Vector3; prev: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; radius: number; hit: Set<Actor>; reflected: boolean;
}
export interface ShotOptions { type: 'dart' | 'crescent'; src: Actor; from: THREE.Vector3; yaw: number; pitch?: number; speed: number; life: number; radius: number; spec: StrikeSpec; mul: number; color: THREE.Color }

/** Phi tiêu và sóng kiếm khí. Phi tiêu bị gạt sẽ bay ngược lại kẻ bắn. */
export class Projectiles {
  private readonly shots: Shot[] = [];
  constructor(private readonly ctx: GameContext) {
    const dartGeo = new THREE.OctahedronGeometry(0.09).scale(0.55, 0.55, 3.2), ring = new THREE.TorusGeometry(0.07, 0.015, 6, 12).translate(0, 0, -0.28), cg = crescentGeometry();
    const steel = pbr({ color: 0xd9dfe6, metalness: 0.9, roughness: 0.25, emissive: 0xff4422, emissiveIntensity: 1.4 });
    for (let i = 0; i < 30; i++) {
      const type = i < 14 ? 'dart' : 'crescent';
      let mesh: THREE.Object3D;
      if (type === 'dart') { mesh = new THREE.Group(); mesh.add(new THREE.Mesh(dartGeo, steel), new THREE.Mesh(ring, steel)); }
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
      this.shots.push({ mesh, type, active: false, src: null as unknown as Actor, element: 'kim', spec: null as unknown as StrikeSpec, mul: 1, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, radius: 0.3, hit: new Set(), reflected: false });
    }
  }
  fire(o: ShotOptions): void {
    const s = this.shots.find((x) => x.type === o.type && !x.active);
    if (!s) return;
    s.active = true; s.src = o.src; s.element = o.src.element; s.spec = o.spec; s.mul = o.mul;
    s.pos.copy(o.from); s.prev.copy(o.from);
    const cp = Math.cos(o.pitch ?? 0);
    s.vel.set(Math.sin(o.yaw) * cp, Math.sin(o.pitch ?? 0), Math.cos(o.yaw) * cp).multiplyScalar(o.speed);
    s.life = s.max = o.life; s.radius = o.radius; s.hit.clear(); s.reflected = false;
    s.mesh.visible = true;
    s.mesh.scale.setScalar(o.type === 'crescent' ? o.radius : 1);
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
  deflect(x: number, z: number, r: number): THREE.Vector3 | null {
    let at: THREE.Vector3 | null = null;
    for (const s of this.shots) if (s.active && s.src.team === 'enemy' && !s.reflected && Math.hypot(s.pos.x - x, s.pos.z - z) < r) { at = s.pos.clone(); this.kill(s); }
    return at;
  }
  private kill(s: Shot): void { s.active = false; s.mesh.visible = false; }
  clear(): void { for (const s of this.shots) this.kill(s); }

  update(dt: number): void {
    const { ctx } = this;
    for (const s of this.shots) {
      if (!s.active) continue;
      s.life -= dt;
      s.prev.copy(s.pos);
      s.pos.addScaledVector(s.vel, dt);
      const ground = ctx.collision.heightAt(s.pos.x, s.pos.z);
      // Kiếm khí trườn theo địa hình, phi tiêu bay thẳng
      if (s.type === 'crescent') { s.pos.y += (ground + 1.05 - s.pos.y) * Math.min(1, dt * 12); }
      let blocked = s.life <= 0 || (s.type === 'dart' && s.pos.y < ground + 0.03);
      if (!blocked) for (const c of ctx.collision.near(s.pos.x, s.pos.z)) if (c.blocksCamera && CollisionWorld.penetration(c, s.pos.x, s.pos.z, 0.1) > 0) { blocked = true; break; }
      if (blocked) {
        if (s.life > 0) { ctx.vfx.sparks(s.pos, SPARK, 8, 3.5); ctx.sound('block', s.pos, 0.35); }
        this.kill(s);
        continue;
      }
      if (s.type === 'crescent') {
        ((s.mesh.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uFade.value = Math.min(1, s.life / (s.max * 0.3));
        const u = ((s.mesh.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uCol.value as THREE.Color, side = (Math.random() - 0.5) * 2 * s.radius, y = Math.atan2(s.vel.x, s.vel.z);
        ctx.vfx.particle(s.pos.x + Math.cos(y) * side, s.pos.y + (Math.random() - 0.5) * 0.5, s.pos.z - Math.sin(y) * side, 0, 0.6, 0, u, 0.05, 0.35, 0, 1, true, 1.6);
      } else ctx.vfx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, SPARK, 0.035, 0.16, 0, 0, true, 1);
      this.orient(s);
      const targets: Actor[] = s.src.team === 'player' || s.reflected ? ctx.enemies : [ctx.player];
      for (const t of [...targets]) {
        if (!s.active || !t.alive || s.hit.has(t)) continue;
        if (Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z) > s.radius + t.radius) continue;
        const dy = s.pos.y - t.pos.y - t.liftY;
        if (dy < -0.5 || dy > t.height + 0.4) continue;
        s.hit.add(t);
        const src = s.reflected ? ctx.player : s.src;
        const out = ctx.combat.strike(src, t, s.spec, s.mul, s.pos.clone(), s.element);
        if (s.type === 'dart') {
          if (out === 'parry') {
            const back = s.src.center(new THREE.Vector3()).sub(s.pos).normalize();
            s.vel.copy(back).multiplyScalar(s.vel.length() * 1.35);
            s.reflected = true; s.mul *= 2.4; s.life = 1.4; s.hit.clear(); s.hit.add(ctx.player);
          } else if (out !== 'evade') this.kill(s);
        } else if (s.src.team === 'enemy' && out !== 'evade') this.kill(s);
      }
    }
  }
  interpolate(alpha: number): void { for (const s of this.shots) if (s.active) s.mesh.position.lerpVectors(s.prev, s.pos, alpha); }
}
const SPARK = new THREE.Color(1, 0.5, 0.2);
