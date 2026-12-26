import * as THREE from 'three';
import { knifeParts } from './bolts';

/** Phi đao cắm trên đất chờ nhặt lại. Một lưới instanced dựng sẵn, chỉ tốn một lượt vẽ. */
export class GroundKnives {
  private readonly list: { x: number; y: number; z: number; t: number; yaw: number; born: number }[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly one = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  constructor(scene: THREE.Scene, private readonly max: number) {
    const { geometry, material } = knifeParts();
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
  }
  get count(): number { return this.list.length; }
  drop(x: number, y: number, z: number, life: number): void { if (this.list.length >= this.max) this.list.shift(); this.list.push({ x, y, z, t: life, yaw: Math.random() * 6.28, born: 0 }); }
  /** Nhặt thanh gần nhất trong tầm với. Thanh vừa cắm phải đợi một nhịp mới nhặt được. */
  take(x: number, z: number, r: number): THREE.Vector3 | null {
    const i = this.list.findIndex((k) => k.born > 0.25 && Math.hypot(k.x - x, k.z - z) < r);
    if (i < 0) return null;
    const [k] = this.list.splice(i, 1);
    return new THREE.Vector3(k.x, k.y + 0.3, k.z);
  }
  takeAll(): THREE.Vector3[] { return this.list.splice(0).map((k) => new THREE.Vector3(k.x, k.y, k.z)); }
  clear(): void { this.list.length = 0; this.mesh.count = 0; }
  update(dt: number): void {
    if (!this.list.length && !this.mesh.count) return;
    for (let i = this.list.length - 1; i >= 0; i--) { const k = this.list[i]; k.born += dt; if ((k.t -= dt) <= 0) this.list.splice(i, 1); }
    this.mesh.count = this.list.length;
    this.list.forEach((k, i) => {
      const s = Math.min(1, k.t / 0.6);
      this.mesh.setMatrixAt(i, this.m.compose(this.at.set(k.x, k.y + 0.17, k.z), this.q.setFromEuler(this.e.set(1.2, k.yaw, 0)), this.one.setScalar(1.15 * s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
