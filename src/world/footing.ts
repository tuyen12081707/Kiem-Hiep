import type * as THREE from 'three';

/** Kích thước lưới đất do `terrain` dựng, để nội suy đúng tam giác của nó. */
export interface LandGrid { x0: number; z0: number; dx: number; dz: number; nx: number; nz: number }
type P3 = readonly [number, number, number];
const CELL = 0.25, NONE = -1e9;

/**
 * Cao độ đi được, lấy từ đúng những mặt được vẽ nên chân không lún mà cũng không hụt: tam giác của lưới đất, cộng các lớp phủ
 * (sàn, lối lát, bậc thang, mặt cầu) nướng vào lưới ô 25 cm. Hỏi độ cao chỉ còn là một phép nội suy, dù mỗi nhịp hỏi hàng trăm lần.
 */
export class Footing {
  private readonly pos: Float32Array;
  private readonly g: LandGrid;
  private readonly nx: number;
  private readonly nz: number;
  private readonly top: Float32Array;
  /** Đất phải nằm dưới lớp phủ ít nhất chừng này. */
  private readonly gap: Float32Array;

  constructor(private readonly land: THREE.Mesh, private readonly x0: number, x1: number, private readonly z0: number, z1: number) {
    this.pos = land.geometry.attributes.position.array as Float32Array; this.g = land.userData.grid as LandGrid;
    this.nx = Math.ceil((x1 - x0) / CELL) + 1; this.nz = Math.ceil((z1 - z0) / CELL) + 1;
    this.top = new Float32Array(this.nx * this.nz).fill(NONE); this.gap = new Float32Array(this.nx * this.nz);
  }

  private lay(k: number, y: number, gap: number): void { if (y > this.top[k]) { this.top[k] = y; this.gap[k] = gap; } }
  /** Sàn tròn phẳng. */
  disc(x: number, z: number, r: number, y: number, gap = 0.025): void {
    const { nx, nz, x0, z0 } = this;
    for (let j = Math.max(0, Math.ceil((z - r - z0) / CELL)); j < nz && z0 + j * CELL <= z + r; j++) for (let i = Math.max(0, Math.ceil((x - r - x0) / CELL)); i < nx && x0 + i * CELL <= x + r; i++) if ((x0 + i * CELL - x) ** 2 + (z0 + j * CELL - z) ** 2 <= r * r) this.lay(j * nx + i, y, gap);
  }
  tri(a: P3, b: P3, c: P3, gap = 0.025): void {
    const { nx, nz, x0, z0 } = this, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) return;
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0], c[0]) - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0], c[0]) - x0) / CELL)), j0 = Math.max(0, Math.ceil((Math.min(a[2], b[2], c[2]) - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((Math.max(a[2], b[2], c[2]) - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * CELL - c[0], z = z0 + j * CELL - c[2], u = ((b[2] - c[2]) * x + (c[0] - b[0]) * z) / d, v = ((c[2] - a[2]) * x + (a[0] - c[0]) * z) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) this.lay(j * nx + i, u * a[1] + v * b[1] + (1 - u - v) * c[1], gap);
    }
  }
  /** Dải mặt phẳng chạy dọc theo một đường: `at(o, v)` cho điểm ở quãng o, lệch ngang v. */
  ribbon(at: (o: number, v: number) => P3, from: number, to: number, half: number, n: number, gap?: number): void {
    for (let i = 0; i < n; i++) { const o = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n, a = at(o, -half), b = at(o, half), c = at(q, -half), d = at(q, half); this.tri(a, c, b, gap); this.tri(b, c, d, gap); }
  }

  /** Dìm lưới đất xuống dưới mọi lớp phủ rồi chốt lưới cao độ. Gọi một lần, sau khi khai xong các lớp phủ. */
  settle(): this {
    const { nx, nz, top, gap, x0, z0, pos, g } = this, drop = new Float32Array(pos.length / 3); let sunk = false;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (top[k] === NONE) continue;
      const x = x0 + i * CELL, z = z0 + j * CELL, over = this.soil(x, z) - top[k] + gap[k]; if (over <= 0) continue;
      // Hạ cả ba đỉnh của tam giác thì mọi điểm trên nó thấp đi ít nhất chừng ấy
      const u = Math.min(g.nx - 1, Math.max(0, Math.floor((x - g.x0) / g.dx))), v = Math.min(g.nz - 1, Math.max(0, Math.floor((z - g.z0) / g.dz))), a = v * (g.nx + 1) + u, b = a + g.nx + 1, far = (x - g.x0) / g.dx - u + (z - g.z0) / g.dz - v > 1 ? b + 1 : a;
      sunk = true; if (over > drop[far]) drop[far] = over; if (over > drop[b]) drop[b] = over; if (over > drop[a + 1]) drop[a + 1] = over;
    }
    if (sunk) { for (let i = 0; i < drop.length; i++) pos[i * 3 + 1] -= drop[i]; this.land.geometry.attributes.position.needsUpdate = true; this.land.geometry.computeVertexNormals(); }
    // Viền quanh lớp phủ cũng ghi độ cao đất, để bước lên xuống mép là một dốc ngắn chứ không phải nấc
    const near: number[] = [];
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (top[k] !== NONE) top[k] = Math.max(top[k], this.soil(x0 + i * CELL, z0 + j * CELL));
      else if (top[k - 1] !== NONE || top[k + 1] !== NONE || top[k - nx] !== NONE || top[k + nx] !== NONE || top[k - nx - 1] !== NONE || top[k - nx + 1] !== NONE || top[k + nx - 1] !== NONE || top[k + nx + 1] !== NONE) near.push(k, this.soil(x0 + i * CELL, z0 + j * CELL));
    }
    for (let i = 0; i < near.length; i += 2) top[near[i]] = near[i + 1];
    return this;
  }

  /** Độ cao lưới đất, đúng tam giác được vẽ. */
  soil(x: number, z: number): number {
    const { pos, g } = this, fx = (x - g.x0) / g.dx, fz = (z - g.z0) / g.dz, i = Math.min(g.nx - 1, Math.max(0, Math.floor(fx))), j = Math.min(g.nz - 1, Math.max(0, Math.floor(fz))), u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j)), a = (j * (g.nx + 1) + i) * 3 + 1, b = a + (g.nx + 1) * 3;
    return u + v <= 1 ? pos[a] + u * (pos[a + 3] - pos[a]) + v * (pos[b] - pos[a]) : pos[b + 3] + (1 - u) * (pos[b] - pos[b + 3]) + (1 - v) * (pos[a + 3] - pos[b + 3]);
  }
  readonly at = (x: number, z: number): number => {
    const fx = (x - this.x0) / CELL, fz = (z - this.z0) / CELL, i = Math.floor(fx), j = Math.floor(fz), { top, nx } = this;
    if (i >= 0 && j >= 0 && i < nx - 1 && j < this.nz - 1) {
      const k = j * nx + i, a = top[k], b = top[k + 1], c = top[k + nx], d = top[k + nx + 1];
      if (a !== NONE && b !== NONE && c !== NONE && d !== NONE) { const u = fx - i, v = fz - j, p = a + (b - a) * u; return p + (c + (d - c) * u - p) * v; }
    }
    return this.soil(x, z);
  };
}
