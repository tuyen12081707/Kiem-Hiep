import * as THREE from 'three';
import { STONES } from '../core/balance';
import { TAU } from '../core/math';
import { pbr } from '../engine/materials';
import type { GameContext } from '../game/context';

interface Stone { active: boolean; value: number; pos: THREE.Vector3; vel: THREE.Vector3; age: number }
const MAX = 80;

/** Linh Thạch: tinh thể nảy ra từ kẻ địch rồi tự bay về người chơi khi lại gần. */
export class SpiritStones {
  private readonly items: Stone[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly color = new THREE.Color(0.3, 1, 0.8);
  private chain = 0;
  constructor(private readonly ctx: GameContext) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11).scale(0.75, 1.35, 0.75), pbr({ color: 0x9cf5df, emissive: 0x2fe6b0, emissiveIntensity: 1.7, roughness: 0.15, metalness: 0.1 }), MAX);
    this.mesh.frustumCulled = false;
    ctx.engine.scene.add(this.mesh);
    for (let i = 0; i < MAX; i++) { this.items.push({ active: false, value: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0 }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); }
  }
  burst(p: THREE.Vector3, total: number): void {
    const n = Math.min(16, Math.max(1, Math.ceil(total / 3)));
    let left = total;
    for (let i = 0; i < n; i++) {
      const v = Math.floor(left / (n - i));
      left -= v;
      const s = this.items.find((x) => !x.active);
      // Hết chỗ trong pool: cộng thẳng để không bao giờ mất Linh Thạch của người chơi
      if (!s) { this.collect(v); continue; }
      const a = Math.random() * TAU, k = 1.4 + Math.random() * 2.2;
      s.active = true; s.value = v; s.age = 0;
      s.pos.copy(p);
      s.vel.set(Math.cos(a) * k, 3.4 + Math.random() * 2.4, Math.sin(a) * k);
    }
  }
  private collect(v: number): void { this.ctx.player.stones += v; this.ctx.events.emit('stones', { amount: v }); }
  /** Gom hết phần còn trên đất (khi đổi khu vực hoặc hạ gục người chơi). */
  collectAll(): void { for (const s of this.items) if (s.active) { s.active = false; this.collect(s.value); } }
  update(dt: number): void {
    const p = this.ctx.player;
    this.chain = Math.max(0, this.chain - dt * 2);
    for (const s of this.items) {
      if (!s.active) continue;
      s.age += dt;
      const d = Math.hypot(p.pos.x - s.pos.x, p.pos.y + 0.9 - s.pos.y, p.pos.z - s.pos.z);
      if (s.age > 0.7 && p.alive && (d < STONES.magnet || s.age > 6)) {
        const k = 9 + s.age * 3;
        s.vel.set(((p.pos.x - s.pos.x) / d) * k, ((p.pos.y + 0.9 - s.pos.y) / d) * k, ((p.pos.z - s.pos.z) / d) * k);
        if (d < STONES.pickup) {
          s.active = false;
          this.collect(s.value);
          this.ctx.sound('pickup', undefined, 0.8, Math.floor(this.chain));
          this.chain = Math.min(9, this.chain + 1);
          this.ctx.vfx.sparks(s.pos, this.color, 4, 2);
          continue;
        }
      } else {
        s.vel.y -= 13 * dt;
        const g = this.ctx.collision.heightAt(s.pos.x, s.pos.z) + 0.22;
        if (s.pos.y < g && s.vel.y < 0) { s.pos.y = g; s.vel.y *= -0.42; s.vel.x *= 0.6; s.vel.z *= 0.6; }
        this.ctx.collision.move(s.pos, s.vel.x * dt, s.vel.z * dt, 0.12);
        s.pos.y += s.vel.y * dt;
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
    }
  }
  render(time: number): void {
    this.items.forEach((s, i) => {
      if (s.active) this.m.compose(s.pos, this.q.setFromEuler(this.e.set(0.2, time * 2.6 + i, 0)), this.s.setScalar(0.85 + s.value * 0.05));
      else this.m.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear(): void { for (const s of this.items) s.active = false; }
}
