import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import type { CollisionWorld } from '../world/Collision';
import { U } from './materials';

/** Góc nhìn chếch từ trên xuống lúc bình thường. */
const TILT = 0.4;

/** Camera góc nhìn thứ ba: quay chuột, bám mục tiêu khi lock-on, tránh vật cản, rung màn hình. */
export class CameraRig {
  yaw = 0;
  pitch = TILT;
  distance = 8.6;
  /** Người chơi kéo gần hay xa. */
  reach = 1;
  private readonly focus = new THREE.Vector3();
  private trauma = 0;
  private time = 0;
  private current = 8.6;
  private fovKick = 0;
  private roll = 0;
  private zoom = 1;
  private pullTo = 1;
  private pullT = 0;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  snap(x: number, y: number, z: number, yaw: number): void {
    this.focus.set(x, y + 1.5, z);
    this.yaw = yaw;
    this.pitch = TILT;
    this.current = this.distance * this.reach;
    this.zoom = 1;
    this.pullT = 0;
    this.trauma = 0;
  }
  shake(v: number): void { this.trauma = Math.min(1, this.trauma + v); }
  kick(v: number): void { this.fovKick = Math.max(this.fovKick, v); }
  /** Lùi máy ra xa `k` lần trong `time` giây để thấy trọn chiêu lớn. */
  pull(k: number, time: number): void { if (this.pullT <= 0 || k >= this.pullTo) this.pullTo = k; this.pullT = Math.max(this.pullT, time); }
  look(dx: number, dy: number): void {
    this.yaw = wrapAngle(this.yaw - dx * 0.0023);
    this.pitch = clamp(this.pitch + dy * 0.0019, -0.42, 1.15);
  }

  update(dt: number, target: THREE.Vector3, lock: { pos: THREE.Vector3; height: number } | null, world: CollisionWorld): void {
    this.time += dt;
    const k = 1 - Math.exp(-14 * dt);
    this.focus.x += (target.x - this.focus.x) * k;
    this.focus.z += (target.z - this.focus.z) * k;
    this.focus.y = damp(this.focus.y, target.y + 1.5, 9, dt);
    let want = this.distance * this.reach;
    if (lock) {
      const dx = lock.pos.x - target.x, dz = lock.pos.z - target.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.6) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 6.5, dt);
      this.pitch = damp(this.pitch, clamp(TILT + 0.02 - (lock.height - 1.8) * 0.04 - (lock.pos.y - target.y) * 0.04, 0.2, 0.62), 4, dt);
      want = clamp(want + d * 0.16, 4.8, 15);
    }
    this.zoom = damp(this.zoom, (this.pullT -= dt) > 0 ? this.pullTo : 1, 3.5, dt);
    want *= this.zoom;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    // Lệch vai phải nhẹ để nhân vật không che mục tiêu.
    const ox = -fz * 0.45, oz = fx * 0.45;
    const ax = this.focus.x + ox, ay = this.focus.y + (this.zoom - 1) * 1.7, az = this.focus.z + oz;
    const bx = ax - fx * cp * want, by = ay + sp * want, bz = az - fz * cp * want;
    const clear = world.raycast(ax, ay, az, bx, by, bz, 0.25);
    const dist = Math.max(1.1, want * clear);
    this.current = dist < this.current ? damp(this.current, dist, 26, dt) : damp(this.current, dist, 4, dt);
    U.uHero.value.set(this.focus.x, this.focus.y - 0.3, this.focus.z, 1);
    const c = this.camera;
    c.position.set(ax - fx * cp * this.current, ay + sp * this.current, az - fz * cp * this.current);
    c.position.y = Math.max(c.position.y, world.heightAt(c.position.x, c.position.z) + 0.25);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma, t = this.time * 34;
    c.position.x += Math.sin(t * 1.1) * s * 0.22;
    c.position.y += Math.sin(t * 1.37 + 2) * s * 0.2;
    c.lookAt(ax + fx * 2, ay - sp * 0.6 + Math.sin(t * 0.9) * s * 0.12, az + fz * 2);
    this.roll = Math.sin(t * 0.83 + 1) * s * 0.03;
    c.rotateZ(this.roll);
    this.fovKick = damp(this.fovKick, 0, 6, dt);
    // Màn dọc hẹp ngang: mở rộng góc nhìn để vẫn thấy địch hai bên
    const fov = (c.aspect < 1.1 ? Math.min(84, Math.atan(Math.tan(0.52) / c.aspect) * 360 / Math.PI) : 56) + this.fovKick;
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
