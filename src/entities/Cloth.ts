import * as THREE from 'three';
import { U } from '../engine/materials';

export interface ClothOptions { cols: number; rows: number; topWidth: number; bottomWidth: number; length: number; stiffness: number; gravity: number }

/** Vải Verlet mô phỏng trong hệ tọa độ thế giới: áo choàng, dải lụa bay theo vận tốc di chuyển và gió. */
export class Cloth {
  readonly mesh: THREE.Mesh;
  private readonly p: Float32Array;
  private readonly q: Float32Array;
  private readonly restX: number[] = [];
  private readonly restY: number;
  private readonly tmp = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private ready = false;

  constructor(private readonly o: ClothOptions, material: THREE.Material, depth: THREE.Material, private readonly attach: THREE.Object3D, private readonly offset: THREE.Vector3) {
    const n = o.cols * o.rows;
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    this.restY = o.length / (o.rows - 1);
    for (let r = 0; r < o.rows; r++) {
      const w = o.topWidth + (o.bottomWidth - o.topWidth) * (r / (o.rows - 1));
      this.restX.push(w / Math.max(1, o.cols - 1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let r = 0; r < o.rows; r++) for (let c = 0; c < o.cols; c++) {
      const i = r * o.cols + c;
      uv[i * 2] = c / Math.max(1, o.cols - 1);
      uv[i * 2 + 1] = r / (o.rows - 1);
      if (r < o.rows - 1 && c < o.cols - 1) idx.push(i, i + o.cols, i + 1, i + 1, i + o.cols, i + o.cols + 1);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.customDepthMaterial = depth;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  private anchorPoint(c: number, out: THREE.Vector3): THREE.Vector3 {
    const t = this.o.cols > 1 ? c / (this.o.cols - 1) - 0.5 : 0;
    // Bờ vai cong: mép áo ôm về phía trước.
    out.set(-t * this.o.topWidth, this.offset.y - Math.abs(t) * 0.04, this.offset.z + t * t * this.o.topWidth * 0.55);
    return this.attach.localToWorld(out);
  }
  reset(): void {
    const { cols, rows } = this.o;
    for (let c = 0; c < cols; c++) {
      this.anchorPoint(c, this.tmp);
      for (let r = 0; r < rows; r++) {
        const i = (r * cols + c) * 3;
        this.p[i] = this.q[i] = this.tmp.x;
        this.p[i + 1] = this.q[i + 1] = this.tmp.y - r * this.restY;
        this.p[i + 2] = this.q[i + 2] = this.tmp.z;
      }
    }
    this.ready = true;
  }

  /** (bx,bz) là trục thân người; radius là bán kính thân để vải không xuyên qua lưng. */
  update(dt: number, bx: number, bz: number, groundY: number, radius: number, topY: number): void {
    const { cols, rows, gravity, stiffness } = this.o;
    const { p, q } = this;
    this.anchorPoint(0, this.anchor);
    if (!this.ready || Math.hypot(p[0] - this.anchor.x, p[1] - this.anchor.y, p[2] - this.anchor.z) > 1.6) this.reset();
    const t = U.uTime.value, wind = U.uWind.value;
    const dt2 = dt * dt;
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * 3;
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const gust = Math.sin(t * 1.9 + z * 0.8 + c * 0.6) + 0.6 * Math.sin(t * 4.3 + r * 0.9 + c * 1.4);
      const drag = 0.965;
      p[i] += (x - q[i]) * drag + (1.5 + gust * 1.5) * wind * dt2 * (r / rows);
      p[i + 1] += (y - q[i + 1]) * drag - gravity * dt2;
      p[i + 2] += (z - q[i + 2]) * drag + (0.9 + gust * 0.9) * wind * dt2 * (r / rows);
      q[i] = x; q[i + 1] = y; q[i + 2] = z;
    }
    for (let c = 0; c < cols; c++) {
      this.anchorPoint(c, this.tmp);
      const i = c * 3;
      p[i] = q[i] = this.tmp.x; p[i + 1] = q[i + 1] = this.tmp.y; p[i + 2] = q[i + 2] = this.tmp.z;
    }
    for (let it = 0; it < 4; it++) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (r > 0) this.link(i - cols, i, this.restY, r === 1, 1);
        if (c > 0) this.link(i - 1, i, this.restX[r], r === 0, stiffness);
      }
      for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 3;
        const dx = p[i] - bx, dz = p[i + 2] - bz, d = Math.hypot(dx, dz);
        const rad = radius * (0.78 + 0.85 * (r / rows));
        if (p[i + 1] < topY && d < rad && d > 1e-4) { p[i] = bx + (dx / d) * rad; p[i + 2] = bz + (dz / d) * rad; }
        if (p[i + 1] < groundY + 0.03) p[i + 1] = groundY + 0.03;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  }
  private link(a: number, b: number, rest: number, aPinned: boolean, k: number): void {
    const p = this.p, i = a * 3, j = b * 3;
    const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2];
    const d = Math.hypot(dx, dy, dz) || 1e-5;
    const f = ((d - rest) / d) * k;
    const wa = aPinned ? 0 : 0.5, wb = aPinned ? 1 : 0.5;
    if (aPinned && b < this.o.cols) return;
    p[i] += dx * f * wa; p[i + 1] += dy * f * wa; p[i + 2] += dz * f * wa;
    p[j] -= dx * f * wb; p[j + 1] -= dy * f * wb; p[j + 2] -= dz * f * wb;
  }
}
