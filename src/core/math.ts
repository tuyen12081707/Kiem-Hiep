export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number): number => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Nội suy mũ, không phụ thuộc bước thời gian. */
export const damp = (a: number, b: number, k: number, dt: number): number => lerp(a, b, 1 - Math.exp(-k * dt));
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (a: number): number => {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
};
export const lerpAngle = (a: number, b: number, t: number): number => a + wrapAngle(b - a) * t;
export const dampAngle = (a: number, b: number, k: number, dt: number): number => lerpAngle(a, b, 1 - Math.exp(-k * dt));
export const dist2 = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

/** Bộ sinh số giả ngẫu nhiên có hạt giống (mulberry32) để cảnh dựng ra luôn giống nhau. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), ux),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux),
    uz,
  );
}
export function fbm2(x: number, z: number, octaves = 4): number {
  let a = 0.5, f = 0, n = 0;
  for (let i = 0; i < octaves; i++) {
    f += a * noise2(x, z);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 17.1;
    z = z * 2.03 + 9.7;
  }
  return f / n;
}

/** Khoảng cách từ điểm tới đoạn thẳng trên mặt phẳng XZ. */
export function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? clamp01(((px - ax) * dx + (pz - az) * dz) / l2) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
