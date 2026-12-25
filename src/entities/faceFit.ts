import type { FaceKey } from './Avatar';

/**
 * Từ mốc khuôn mặt trong ảnh suy ra các thanh trượt nặn mặt. Thuần toán, không đụng tới ảnh.
 * basis.json do tools/harness/facecal.mjs đo: soi chính nhân vật ở từng mức kéo để biết mỗi thanh dời các mốc đi đâu.
 */
export type P3 = [number, number, number];
export interface Basis { keys: FaceKey[]; /** Mốc trung bình của mặt người. */ mean: P3[]; /** Với mỗi thanh: dx, dy của từng mốc khi kéo tới 1. */ push: Record<'m' | 'f', number[][]>; /** Mặt nghiêm trung bình của nhiều người lệch khỏi `mean` bao nhiêu. */ base: number[]; /** Nụ cười hết cỡ dời thêm các mốc đi đâu, để trừ ra. */ smile: number[] }

const g = (a: number[], w: number): [number, number][] => a.map((i) => [i, w]);
/** Mốc dùng để so (số thứ tự của Face Landmarker) và độ quan trọng. */
export const LANDMARKS: readonly [number, number][] = [
  ...g([10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], 1),
  ...g([33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466], 2),
  ...g([46, 53, 52, 65, 55, 70, 63, 105, 66, 107, 276, 283, 282, 295, 285, 300, 293, 334, 296, 336], 0.7),
  ...g([1, 2, 4, 5, 6, 168, 195, 197, 98, 327, 64, 294, 48, 278, 49, 279, 129, 358, 94, 19], 1.6),
  ...g([61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409, 13, 14, 78, 308, 82, 312, 87, 317], 1.4),
  ...g([116, 345, 123, 352, 50, 280, 205, 425], 0.8),
];

/** Xoay, dời, co giãn đám mốc cho khớp đám chuẩn nhất (Horn), nhờ vậy ảnh hơi nghiêng đầu vẫn so được. */
export function align(from: P3[], to: P3[]): { points: P3[]; yaw: number; pitch: number } {
  const n = from.length, mid = (p: P3[]): P3 => { const c: P3 = [0, 0, 0]; for (const q of p) for (let k = 0; k < 3; k++) c[k] += q[k] / n; return c; };
  const a = mid(from), b = mid(to), s = Array.from({ length: 3 }, () => [0, 0, 0]);
  let va = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { va += (from[i][j] - a[j]) ** 2; for (let k = 0; k < 3; k++) s[j][k] += (from[i][j] - a[j]) * (to[i][k] - b[k]); }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = s;
  const m = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const shift = Math.max(...m.map((r) => r.reduce((t, v) => t + Math.abs(v), 0)));
  let q = [1, 0.01, 0.01, 0.01];
  for (let it = 0; it < 400; it++) { const v = m.map((r, i) => r.reduce((t, x, j) => t + x * q[j], 0) + shift * q[i]), l = Math.hypot(...v); q = v.map((x) => x / l); }
  const [w, x, y, z] = q, R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  let dot = 0;
  for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) dot += R[k][j] * s[j][k];
  const c = dot / va;
  return {
    points: from.map((p) => R.map((r, k) => c * r.reduce((t, v, j) => t + v * (p[j] - a[j]), 0) + b[k]) as P3),
    yaw: Math.atan2(R[2][0], R[2][2]), pitch: Math.asin(Math.max(-1, Math.min(1, R[2][1]))),
  };
}

/** Giải bình phương tối thiểu có hãm: mặt càng khác trung bình thì thanh càng kéo xa, nhưng không vọt vô lý. */
export function solve(push: number[][], delta: number[], damping: number): number[] {
  const n = push.length, w = LANDMARKS.flatMap(([, v]) => [v * v, v * v]);
  const A = push.map((a, i) => [...push.map((b, j) => a.reduce((t, v, k) => t + v * b[k] * w[k], 0) + (i === j ? damping : 0)), a.reduce((t, v, k) => t + v * delta[k] * w[k], 0)]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let k = i; k <= n; k++) A[r][k] -= f * A[i][k]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}
/** Độ hãm chọn theo sai số đo vòng kín trên chính nhân vật. */
export const DAMPING = 0.5;

export function fitFace(landmarks: P3[], basis: Basis, sex: 'm' | 'f', smile = 0): { face: Partial<Record<FaceKey, number>>; yaw: number; pitch: number } {
  const { points, yaw, pitch } = align(LANDMARKS.map(([i]) => landmarks[i]), basis.mean);
  const v = solve(basis.push[sex], points.flatMap((p, i) => [p[0] - basis.mean[i][0], p[1] - basis.mean[i][1]]).map((d, i) => d - basis.base[i] - smile * basis.smile[i]), DAMPING);
  return { face: Object.fromEntries(basis.keys.map((k, i) => [k, Math.round(Math.max(-1, Math.min(1, v[i])) * 100) / 100])), yaw, pitch };
}

type RGB = [number, number, number];
const lab = ([r, g, b]: RGB): RGB => {
  const l = [r, g, b].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.9505), y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]), z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
/** Ô màu gần nhất trong bảng. Độ sáng tính nhẹ hơn vì ảnh chụp thiếu sáng hay dư sáng là chuyện thường. */
export function nearest(c: RGB, palette: readonly number[], light = 0.7): number {
  const a = lab(c), d = palette.map((p) => { const b = lab([p >> 16, (p >> 8) & 255, p & 255]); return Math.hypot((a[0] - b[0]) * light, a[1] - b[1], a[2] - b[2]); });
  return d.indexOf(Math.min(...d));
}
/** Trung vị từng kênh của các điểm quanh một mốc. */
export function sample(img: { data: Uint8ClampedArray; width: number; height: number }, spots: [number, number][], r: number): RGB {
  const ch: number[][] = [[], [], []];
  for (const [x, y] of spots) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const px = Math.round(x + i), py = Math.round(y + j);
    if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
    for (let k = 0; k < 3; k++) ch[k].push(img.data[(py * img.width + px) * 4 + k]);
  }
  return ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0) as RGB;
}
/** Màu da (hai má, trán) và màu tóc (ngay trên đường chân tóc). landmarks: y đã đổi dấu như Found. */
export function readColors(img: { data: Uint8ClampedArray; width: number; height: number }, landmarks: P3[], skin: readonly number[], hair: readonly number[]): { skin: number; hair: number | null } {
  const at = (i: number): [number, number] => [landmarks[i][0], -landmarks[i][1]], [tx, ty] = at(10), [cx, cy] = at(152), h = Math.hypot(tx - cx, ty - cy), ux = (tx - cx) / h, uy = (ty - cy) / h, r = Math.max(1, Math.round(h * 0.02));
  const s = sample(img, [at(50), at(280), at(205), at(425), at(151), at(108), at(337)], r), k = sample(img, [0.15, 0.19].flatMap((d) => [-0.12, 0, 0.12].map((q): [number, number] => [tx + ux * h * d - uy * h * q, ty + uy * h * d + ux * h * q])), r);
  // Tóc bắt sáng luôn nhạt hơn màu gốc nên làm tối lại trước khi so; hai màu nhuộm cuối bảng không đoán.
  // Trên trán vẫn là màu da thì là hói hoặc cạo sát: không đoán màu tóc
  const a = lab(s), b = lab(k);
  return { skin: nearest(s, skin), hair: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 14 ? null : nearest(k.map((v) => v * 0.55) as RGB, hair.slice(0, 5), 1) };
}
