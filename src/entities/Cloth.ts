import * as THREE from 'three';
import { U } from '../engine/materials';

export interface ClothOptions { cols: number; rows: number; topWidth: number; bottomWidth: number; length: number; stiffness: number; gravity: number }

/** Quãng vải được phép trễ sau thân mỗi tick, mét. Chạy thường khoảng 0,1. */
const MAX_LAG = 0.07;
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

  /** Dải này có buộc vào vật đó không. */
  hangsFrom(o: THREE.Object3D): boolean { return this.attach === o; }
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
    out.set(this.offset.x - t * this.o.topWidth, this.offset.y - Math.abs(t) * 0.04, this.offset.z + t * t * this.o.topWidth * 0.55);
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

  /** Trục thân đi từ hông tới cổ nên cúi người vẫn đúng; vải lọt vào thân luôn bị đẩy ra phía lưng (theo yaw). */
  update(dt: number, hips: THREE.Vector3, neck: THREE.Vector3, yaw: number, groundY: number, radius: number): void {
    const { cols, rows, gravity, stiffness } = this.o;
    const { p, q } = this;
    this.anchorPoint(0, this.anchor);
    this.carry();
    if (!this.ready || Math.hypot(p[0] - this.anchor.x, p[1] - this.anchor.y, p[2] - this.anchor.z) > 1.6) this.reset();
    const t = U.uTime.value, wind = U.uWind.value;
    const dt2 = dt * dt, fx = Math.sin(yaw), fz = Math.cos(yaw), span = Math.max(0.1, neck.y - hips.y);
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
        const h = Math.min(1, Math.max(0, (p[i + 1] - hips.y) / span)), bx = hips.x + (neck.x - hips.x) * h, bz = hips.z + (neck.z - hips.z) * h;
        const dx = p[i] - bx, dz = p[i + 2] - bz, side = dx * fz - dz * fx;
        const rad = radius * (0.78 + 0.85 * (r / rows));
        if (p[i + 1] < neck.y && dx * dx + dz * dz < rad * rad) { const back = Math.sqrt(rad * rad - side * side); p[i] = bx + side * fz - back * fx; p[i + 2] = bz - side * fx - back * fz; }
        if (p[i + 1] < groundY + 0.03) p[i + 1] = groundY + 0.03;
      }
    }
    this.limitStretch();
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  }
  /** Lướt, lộn, rơi nhanh: cả tấm vải được kéo theo thân, chỉ chừa lại một phần trễ để còn bay. */
  private carry(): void {
    const { p, q, anchor } = this, dx = anchor.x - p[0], dy = anchor.y - p[1], dz = anchor.z - p[2], d = Math.hypot(dx, dy, dz);
    if (!this.ready || d < MAX_LAG) return;
    const k = 1 - MAX_LAG / d;
    for (let i = 0; i < p.length; i += 3) { p[i] += dx * k; p[i + 1] += dy * k; p[i + 2] += dz * k; q[i] += dx * k; q[i + 1] += dy * k; q[i + 2] += dz * k; }
  }
  /** Chốt độ dài từ trên xuống: vải không bao giờ giãn thành dải dài, cũng không dựng ngược quá vai. */
  private limitStretch(): void {
    const { cols, rows } = this.o, { p, q } = this, max = this.restY * 1.06, top = this.anchor.y + 0.12;
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const j = (r * cols + c) * 3, i = j - cols * 3;
      if (p[j + 1] > top) { p[j + 1] = top; q[j + 1] = top; }
      const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.hypot(dx, dy, dz);
      if (d <= max) continue;
      const k = max / d - 1;
      p[j] += dx * k; p[j + 1] += dy * k; p[j + 2] += dz * k;
      q[j] += dx * k; q[j + 1] += dy * k; q[j + 2] += dz * k;
    }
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
