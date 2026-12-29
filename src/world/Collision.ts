import { clamp, lerp, smoothstep } from '../core/math';

/** Va chạm thuần logic trên mặt phẳng XZ cộng độ cao mặt đất. Mọi di chuyển trong game đều đi qua CollisionWorld.move. */

export interface CircleCollider { type: 'circle'; x: number; z: number; r: number; blocksCamera?: boolean }
export interface BoxCollider { type: 'box'; x: number; z: number; hx: number; hz: number; rot: number; blocksCamera?: boolean }
export type Collider = CircleCollider | BoxCollider;

export type BoundsShape =
  | { type: 'path'; points: { x: number; z: number; r: number }[] }
  | { type: 'rect'; x0: number; x1: number; z0: number; z1: number };

/** Khoảng cách có dấu tới biên: âm là nằm trong. */
function shapeDistance(s: BoundsShape, x: number, z: number): number {
  if (s.type === 'rect') return Math.max(s.x0 - x, x - s.x1, s.z0 - z, z - s.z1);
  let best = Infinity;
  for (let i = 0; i < s.points.length; i++) {
    const a = s.points[i];
    const b = s.points[Math.min(i + 1, s.points.length - 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - (a.r + (b.r - a.r) * t));
  }
  return best;
}

export interface Mover { x: number; y: number; z: number }
/** Khối nhà camera không được lọt vào trong. top là độ cao nóc. */
export interface Wall { x: number; z: number; r: number; top: number }
export interface Boom { rise: number; open: number }

const MAX_SUBSTEP = 0.18;

export class CollisionWorld {
  readonly colliders: Collider[] = [];
  /** Cổng/kết giới tạm thời, bật tắt theo trận đấu. */
  readonly dynamic = new Set<Collider>();
  /** Vòng chắn võ đài: ai ở trong thì không ra được. Bán kính đổi được giữa trận, đứng yên cũng bị đẩy vào. */
  ring: { x: number; z: number; r: number } | null = null;
  private readonly grid = new Map<number, Collider[]>();
  private readonly cell = 4;
  /** Chỉ camera đọc. Cột, cổng, tượng và cây tự mờ khi che người chơi nên không khai ở đây. */
  readonly walls: Wall[] = [];
  /** Độ cao của mặt lưới đất đang vẽ, nếu khu vực có. */
  relief: ((x: number, z: number) => number) | null = null;
  private readonly slopes = new Float64Array(19);

  constructor(readonly heightAt: (x: number, z: number) => number, readonly bounds: BoundsShape[]) {}

  addCircle(x: number, z: number, r: number, blocksCamera = false): CircleCollider {
    const c: CircleCollider = { type: 'circle', x, z, r, blocksCamera };
    this.insert(c, r, r);
    return c;
  }
  addBox(x: number, z: number, hx: number, hz: number, rot = 0, blocksCamera = true): BoxCollider {
    const c: BoxCollider = { type: 'box', x, z, hx, hz, rot, blocksCamera };
    const e = Math.hypot(hx, hz);
    this.insert(c, e, e);
    return c;
  }
  private key(ix: number, iz: number): number { return (ix + 2048) * 4096 + (iz + 2048); }
  private insert(c: Collider, ex: number, ez: number): void {
    this.colliders.push(c);
    const m = 1.2;
    for (let ix = Math.floor((c.x - ex - m) / this.cell); ix <= Math.floor((c.x + ex + m) / this.cell); ix++) {
      for (let iz = Math.floor((c.z - ez - m) / this.cell); iz <= Math.floor((c.z + ez + m) / this.cell); iz++) {
        const k = this.key(ix, iz);
        const list = this.grid.get(k);
        if (list) list.push(c); else this.grid.set(k, [c]);
      }
    }
  }
  near(x: number, z: number): readonly Collider[] {
    return this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))) ?? [];
  }

  boundaryDistance(x: number, z: number): number {
    let d = Infinity;
    for (const s of this.bounds) d = Math.min(d, shapeDistance(s, x, z));
    return this.ring ? Math.max(d, Math.hypot(x - this.ring.x, z - this.ring.z) - this.ring.r) : d;
  }

  /** Độ xuyên của hình tròn bán kính r vào collider; > 0 là đang lún. */
  static penetration(c: Collider, x: number, z: number, r: number): number {
    if (c.type === 'circle') return c.r + r - Math.hypot(x - c.x, z - c.z);
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const dx = x - c.x, dz = z - c.z;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    const qx = Math.abs(lx) - c.hx, qz = Math.abs(lz) - c.hz;
    if (qx <= 0 && qz <= 0) return r - Math.max(qx, qz);
    return r - Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  }

  private pushOut(c: Collider, p: Mover, r: number): boolean {
    if (c.type === 'circle') {
      let dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + r;
      if (d >= min) return false;
      if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
      p.x = c.x + dx * min;
      p.z = c.z + dz * min;
      return true;
    }
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const dx = p.x - c.x, dz = p.z - c.z;
    let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    const cx = clamp(lx, -c.hx, c.hx), cz = clamp(lz, -c.hz, c.hz);
    const ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
    if (d >= r) return false;
    if (d > 1e-6) {
      lx = cx + (ex / d) * r;
      lz = cz + (ez / d) * r;
    } else if (c.hx - Math.abs(lx) < c.hz - Math.abs(lz)) {
      lx = (lx < 0 ? -1 : 1) * (c.hx + r);
    } else {
      lz = (lz < 0 ? -1 : 1) * (c.hz + r);
    }
    p.x = c.x + lx * cs + lz * sn;
    p.z = c.z - lx * sn + lz * cs;
    return true;
  }

  private clampBounds(p: Mover, r: number): void {
    for (let i = 0; i < 6; i++) {
      const d = this.boundaryDistance(p.x, p.z) + r;
      if (d <= 0) return;
      const e = 0.02;
      let gx = this.boundaryDistance(p.x + e, p.z) - this.boundaryDistance(p.x - e, p.z);
      let gz = this.boundaryDistance(p.x, p.z + e) - this.boundaryDistance(p.x, p.z - e);
      const g = Math.hypot(gx, gz);
      if (g < 1e-7) return;
      gx /= g; gz /= g;
      p.x -= gx * (d + 0.001);
      p.z -= gz * (d + 0.001);
    }
  }

  private valid(p: Mover, r: number): boolean {
    if (this.boundaryDistance(p.x, p.z) + r > 0.03) return false;
    for (const c of this.near(p.x, p.z)) if (CollisionWorld.penetration(c, p.x, p.z, r) > 0.03) return false;
    for (const c of this.dynamic) if (CollisionWorld.penetration(c, p.x, p.z, r) > 0.03) return false;
    return true;
  }

  resolve(p: Mover, r: number): void {
    for (let i = 0; i < 5; i++) {
      let moved = false;
      for (const c of this.near(p.x, p.z)) if (this.pushOut(c, p, r)) moved = true;
      for (const c of this.dynamic) if (this.pushOut(c, p, r)) moved = true;
      this.clampBounds(p, r);
      if (!moved) break;
    }
  }

  /** Di chuyển có chia nhỏ bước: trượt theo tường, không xuyên vật cản, không ra khỏi biên. Trả về true nếu bị chặn. */
  move(p: Mover, dx: number, dz: number, r: number): boolean {
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(len / MAX_SUBSTEP));
    const sx = p.x, sz = p.z;
    const wasValid = this.valid(p, r);
    for (let i = 0; i < n; i++) {
      const ox = p.x, oz = p.z;
      p.x += dx / n;
      p.z += dz / n;
      this.resolve(p, r);
      // Khe hẹp giữa hai vật cản có thể không hội tụ: quay về vị trí hợp lệ gần nhất.
      if (wasValid && !this.valid(p, r)) { p.x = ox; p.z = oz; break; }
    }
    return Math.hypot(p.x - sx - dx, p.z - sz - dz) > len * 0.5 + 1e-4;
  }

  /** Chỗ cao nhất của đất mà camera phải đứng trên. */
  crest(x: number, z: number): number { const y = this.heightAt(x, z); return this.relief ? Math.max(y, this.relief(x, z)) : y; }
  /**
   * Cần camera: từ điểm ngắm lùi ra `want` mét. Đất dâng sau lưng thì nâng góc trước (`rise`, tối đa `lift`), còn thiếu mới rút ngắn (`open`, phần chiều dài dùng được).
   */
  boom(ax: number, ay: number, az: number, yaw: number, pitch: number, want: number, lift: number): Boom {
    const sx = -Math.sin(yaw), sz = -Math.cos(yaw), run = want * Math.cos(pitch), n = 16, ang = this.slopes;
    const rim = (h: number): number => Math.atan2(this.crest(ax + sx * h, az + sz * h) + Math.min(0.5, 0.15 * h) - ay, h);
    let need = -9;
    for (let i = 1; i <= n; i++) { ang[i] = rim((run * i) / n); need = Math.max(need, ang[i]); }
    // Vách quá dốc thì nâng góc cũng không vượt qua được, nâng nửa vời chỉ làm hình chao: để nguyên góc và kéo gần
    const cap = Math.min(lift * smoothstep(-0.05, 0.2, pitch), Math.max(0, 1.25 - pitch));
    const rise = clamp(need - pitch, 0, cap) * smoothstep(cap + 0.35, cap, need - pitch), p = pitch + rise, flat = Math.cos(p) * want;
    let open = 1;
    for (let i = 1; i <= n; i++) if (ang[i] > p + 1e-4) {
      // Chia đôi để ra đúng chỗ chạm, nếu không độ dài nhảy theo bậc của mẫu đo
      let lo = (run * (i - 1)) / n, hi = (run * i) / n;
      for (let j = 0; j < 7; j++) { const m = (lo + hi) / 2; if (m > 0.05 && rim(m) > p) hi = m; else lo = m; }
      open = Math.min(1, lo / flat); break;
    }
    for (const w of this.walls) {
      const dx = w.x - ax, dz = w.z - az, side = Math.abs(dx * sz - dz * sx), at = dx * sx + dz * sz - Math.sqrt(Math.max(0, w.r * w.r - side * side));
      if (side >= w.r || at <= 0 || at >= flat) continue;
      // Tia chỉ sượt qua mép thì chưa kéo, càng cắt sâu càng kéo gần
      open = Math.min(open, lerp(1, at / flat, smoothstep(0, Math.min(1.6, w.r * 0.5), w.r - side) * smoothstep(w.top + 0.4, w.top - 1.2, ay + Math.tan(p) * at)));
    }
    return { rise, open };
  }

  /** Tầm nhìn cho AI bắn xa. */
  lineClear(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let i = 1; i < n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      for (const c of this.near(x, z)) {
        if (c.blocksCamera && CollisionWorld.penetration(c, x, z, 0.1) > 0) return false;
      }
    }
    return true;
  }
}

