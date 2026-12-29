import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU } from '../core/math';
import { dragonGeometry, lotusGeometry } from './shapes';

/** Hình khối của chiêu Q từng nhân vật, dựng một lần lúc nạp game. Nhìn về +Z, gốc ở mặt đất hoặc ở tâm quay. Cách diễn ở `Forms.ts`.
 *  uv.y chạy từ gốc tới ngọn, `aK` là loại bề mặt, `aBud` là vị trí lúc còn khép (nụ chưa nở, rễ chưa trồi). */
type P3 = readonly [number, number, number];
type Geo = THREE.BufferGeometry;
/** Thân linh khí, màu sáng thứ hai, tối, lửa, vệt mờ, quầng tròn, cầu vồng, vảy, vàng, khói, hồng, vỏ cây, nước. */
export const K = { body: 0, pale: 1, dark: 2, fire: 3, veil: 4, halo: 5, rainbow: 6, scale: 7, gold: 8, smoke: 9, rose: 10, bark: 11, wet: 12 } as const;
const VEILS = new Set<number>([K.fire, K.veil, K.halo, K.rainbow, K.smoke]);

const tag = (g: Geo, k: number, v?: number | [number, number]): Geo => {
  if (g.index) { g.computeVertexNormals(); g = g.toNonIndexed(); }
  const n = g.attributes.position.count, uv = g.attributes.uv as THREE.BufferAttribute;
  if (typeof v === 'number') for (let i = 0; i < n; i++) uv.setY(i, v);
  else if (v) for (let i = 0; i < n; i++) uv.setY(i, v[0] + (v[1] - v[0]) * uv.getY(i));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(n).fill(k), 1));
  g.setAttribute('aBud', (g.attributes.position as THREE.BufferAttribute).clone());
  return g;
};
/** Dời hình đã gắn nhãn, dời cả vị trí lúc khép. */
const move = (g: Geo, m: THREE.Matrix4): Geo => { g.applyMatrix4(m); (g.attributes.aBud as THREE.BufferAttribute).applyMatrix4(m); return g; };
const EULER = new THREE.Euler();
const put = (g: Geo, at: P3 = [0, 0, 0], rot: P3 = [0, 0, 0], s: number | P3 = 1): Geo => { const k = typeof s === 'number' ? [s, s, s] as const : s; return move(g, new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(EULER.set(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(...k))); };
const bud = (g: Geo, f: (x: number, y: number, z: number) => P3): Geo => { const p = g.attributes.position, b = g.attributes.aBud as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) b.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); return g; };
/** Gộp: phần đặc trước, phần mờ sau, mỗi phần một nhóm vì hai loại dùng hai vật liệu. */
const join = (parts: Geo[]): Geo => {
  const kind = (g: Geo): boolean => VEILS.has(g.attributes.aK.getX(0)), solid = parts.filter((g) => !kind(g)), veil = parts.filter(kind), n = solid.reduce((s, g) => s + g.attributes.position.count, 0);
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aK', 'aBud'].includes(k)) g.deleteAttribute(k);
  const g = mergeGeometries([...solid, ...veil]), all = g.attributes.position.count;
  g.clearGroups(); g.addGroup(0, n, 0); if (all > n) g.addGroup(n, all - n, 1);
  return g;
};

const ball = (r: number, at: P3, s: P3 = [1, 1, 1], k: number = K.body, fine = 12): Geo => put(tag(new THREE.SphereGeometry(r, fine, Math.round(fine * 0.7)), k), at, [0, 0, 0], s);
/** Chóp nhọn, ngọn hướng +Y trước khi xoay. */
const cone = (r: number, h: number, at: P3, rot: P3 = [0, 0, 0], k: number = K.body, sides = 6, thin = 1): Geo => put(tag(new THREE.ConeGeometry(r, h, sides).scale(1, 1, thin), k), at, rot);
/** Hai chóp úp đáy vào nhau: lưỡi dao, vết chém. Dài theo +Z, tâm ở giữa. */
const shardOf = (w: number, h: number, l: number, at: P3, rot: P3 = [0, 0, 0], k: number = K.pale): Geo => put(tag(new THREE.OctahedronGeometry(1).scale(w, h, l), k), at, rot);
/** Ống thuôn theo đường cong, uv.y chạy dọc ống. */
const tube = (pts: readonly P3[], radii: readonly number[], k: number = K.body, sides = 8, v: [number, number] = [0, 1]): Geo => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(6, pts.length * 4), g = new THREE.TubeGeometry(curve, n, 1, sides, false), p = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * (radii.length - 1), j = Math.min(radii.length - 2, Math.floor(f)), r = radii[j] + (radii[j + 1] - radii[j]) * (f - j);
    curve.getPointAt(i / n, c);
    for (let s = 0; s <= sides; s++) { const id = i * (sides + 1) + s; q.fromBufferAttribute(p, id).sub(c).multiplyScalar(r).add(c); p.setXYZ(id, q.x, q.y, q.z); uv.setXY(id, s / sides, i / n); }
  }
  return tag(g, k, v);
};
/** Dải dẹt dọc theo đường cong, bề ngang vuông góc với `up`. */
const strip = (pts: readonly P3[], width: (t: number) => number, up: P3, k: number = K.veil, cuts = 24): Geo => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.PlaneGeometry(1, 1, 2, cuts), p = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(...up);
  for (let i = 0; i < p.count; i++) { const y = uv.getY(i), x = uv.getX(i) - 0.5; curve.getPointAt(y, c); curve.getTangentAt(y, t); t.cross(n).normalize().multiplyScalar(x * width(y)); p.setXYZ(i, c.x + t.x, c.y + t.y, c.z + t.z); }
  return tag(g, k);
};
/** Tấm cắt theo đường viền trong mặt phẳng XY, dày theo Z. */
const plate = (line: readonly (readonly [number, number])[], thick: number, k: number = K.body, bevel = 0.02, v?: number): Geo => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(line.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -thick / 2), p = g.attributes.position, uv = g.attributes.uv;
  g.computeBoundingBox(); const b = g.boundingBox as THREE.Box3;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return tag(g, k, v);
};
const arcOf = (n: number, a0: number, a1: number, f: (a: number, t: number) => P3): P3[] => Array.from({ length: n + 1 }, (_, i) => f(a0 + ((a1 - a0) * i) / n, i / n));
const ring = <T>(n: number, f: (a: number, i: number) => T): T[] => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i));
const both = (f: (s: 1 | -1) => Geo[]): Geo[] => [...f(1), ...f(-1)];
const disc = (r: number, k: number = K.halo): Geo => { const g = new THREE.CircleGeometry(r, 36), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, Math.hypot(p.getX(i), p.getY(i)) / r); return tag(g, k); };
/** Phiến hình thoi gập đôi, gốc ở tâm, ngọn hướng +Z: cánh sen băng, lông vũ, lá. */
const kite = (w: number, l: number, fold: number, k: number = K.body, waist = 0.45, lift = 0): Geo => {
  const a: P3 = [0, 0, 0], m: P3 = [0, fold, l * waist], tip: P3 = [0, lift, l], left: P3 = [-w, lift * 0.3, l * waist], right: P3 = [w, lift * 0.3, l * waist], g = new THREE.BufferGeometry(), t = [a, left, m, left, tip, m, a, m, right, right, m, tip];
  g.setAttribute('position', new THREE.Float32BufferAttribute(t.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t.flatMap((p) => [p[0] / w / 2 + 0.5, p[2] / l]), 2)); g.computeVertexNormals();
  return tag(g, k);
};
/** Đốm lửa hai tấm chéo nhau, ngọn hướng +Y. */
const fire = (w: number, h: number, at: P3): Geo[] => [0, Math.PI / 2].map((a) => put(tag(new THREE.PlaneGeometry(w, h, 1, 6).translate(0, h / 2, 0), K.fire), at, [0, a, 0]));
/** Bông hoa năm cánh ngửa mặt lên +Y. */
const bloom = (r: number, k: number = K.body, core: number = K.gold): Geo[] => [...ring(5, (a) => put(kite(r * 0.42, r, r * 0.12, k, 0.62, r * 0.3), [0, 0, 0], [0, a, 0])), ball(r * 0.2, [0, r * 0.1, 0], [1, 0.6, 1], core, 6)];

// ───────────── Kiếm ─────────────
function moon(): Geo {
  const c = 0.5, tip = 0.95, r = Math.hypot(Math.cos(tip) - c, Math.sin(tip)), b = Math.atan2(Math.sin(tip), Math.cos(tip) - c), out = arcOf(26, tip, TAU - tip, (a) => [Math.cos(a), Math.sin(a), 0]), inn = arcOf(20, TAU - b, b, (a) => [c + Math.cos(a) * r, Math.sin(a) * r, 0]);
  return join([plate([...out, ...inn.slice(1, -1)].map(([x, y]) => [x, y] as const), 0.12, K.body, 0.07), ...both((s) => [strip([[-0.6, 0.5 * s, -0.1], [-0.5, 0.45 * s, -1.2], [-0.3, 0.3 * s, -2.6]], (t) => 0.5 * (1 - t) + 0.05, [0, 1, 0.2])]), put(disc(1.35), [0.05, 0, -0.1])]);
}
function crystal(): Geo {
  const one = (r: number, h: number, at: P3, rot: P3): Geo[] => [put(tag(new THREE.CylinderGeometry(r * 0.92, r * 0.7, h * 0.66, 6).translate(0, h * 0.33, 0).toNonIndexed(), K.body, [0, 0.66]), at, rot), put(tag(new THREE.ConeGeometry(r * 0.92, h * 0.4, 6).translate(0, h * 0.86, 0).toNonIndexed(), K.pale, [0.66, 1]), at, rot)];
  const g = [...one(0.2, 1, [0, -0.05, 0], [0.3, 0, 0.06]), ...one(0.15, 0.78, [0.24, -0.05, 0.05], [0.2, 0, -0.42]), ...one(0.14, 0.66, [-0.24, -0.05, -0.02], [0.2, 0, 0.46]), ...one(0.11, 0.5, [0.08, -0.05, 0.26], [0.75, 0, -0.1]), ...one(0.1, 0.42, [-0.12, -0.05, -0.24], [-0.35, 0, 0.2])];
  for (const x of g) { x.computeVertexNormals(); bud(x, (a, y, z) => [a * 0.35, y * 0.05 - 0.15, z * 0.35]); }
  return join([...g, bud(put(disc(0.62), [0, 0.05, 0], [-Math.PI / 2, 0, 0]), (x, y, z) => [x * 0.2, y, z * 0.2])]);
}
/** Vệt chém thẳng dài 1 theo +Z. */
const slit = (): Geo => join([shardOf(0.03, 0.075, 0.5, [0, 0, 0.5]), strip([[0, 0, 0], [0, 0, 0.5], [0, 0, 1]], (t) => Math.sin(Math.PI * t) * 0.34, [0, 1, 0]), strip([[0, 0, 0], [0, 0, 0.5], [0, 0, 1]], (t) => Math.sin(Math.PI * t) * 0.3, [1, 0, 0])]);
/** Ba vết vuốt cong song song, dựng đứng. */
const claw = (): Geo => join([-0.36, 0, 0.36].flatMap((x, i) => { const pts: P3[] = arcOf(5, 0.95, -0.95, (a) => [x + 0.32 - Math.cos(a) * 0.42 - a * 0.22, Math.sin(a) * (i === 1 ? 1 : 0.84), 0]); return [tube(pts, [0, 0.05, 0.075, 0.05, 0], K.pale, 5), strip(pts, (t) => Math.sin(Math.PI * t) * 0.34, [0, 0, 1])]; }));
function gourd(): Geo {
  const line = [[0, -0.5], [0.2, -0.49], [0.36, -0.38], [0.42, -0.2], [0.36, -0.02], [0.2, 0.1], [0.15, 0.17], [0.2, 0.25], [0.25, 0.36], [0.2, 0.48], [0.08, 0.56], [0.07, 0.68]].map(([x, y]) => new THREE.Vector2(x, y));
  return join([tag(new THREE.LatheGeometry(line, 18), K.body), put(tag(new THREE.TorusGeometry(0.17, 0.05, 6, 16), K.pale), [0, 0.16, 0], [Math.PI / 2, 0, 0]), tube([[0.17, 0.14, 0], [0.34, 0, 0.05], [0.3, -0.24, 0.08], [0.42, -0.5, 0.1]], [0.05, 0.05, 0.04, 0.01], K.pale, 5), put(tag(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), K.dark), [0, 0.74, 0]), strip([[0, 0.72, 0], [0.02, 1, 0.25], [0, 0.9, 0.7], [0, 0.2, 1.05]], (t) => 0.1 + t * 0.12, [1, 0, 0]), strip([[0, 0.72, 0], [0.02, 1, 0.25], [0, 0.9, 0.7], [0, 0.2, 1.05]], (t) => 0.1 + t * 0.12, [0, 0, 1])]);
}
/** Vòng âm thanh lồng nhau quanh người đang lắng nghe. */
const echo = (): Geo => join([[1, 0, 0.02], [0.92, 1.05, 0.5], [0.84, -1.05, -0.5], [0.76, 0.4, 1.35]].map(([r, x, z], i) => put(tag(new THREE.TorusGeometry(r, 0.016, 6, 56), i % 2 ? K.pale : K.body), [0, 0.5, 0], [Math.PI / 2 + x, 0, z])).concat([put(disc(1.05), [0, 0.04, 0], [-Math.PI / 2, 0, 0])]));
/** Lưỡi chém vòng tròn: mép sáng và vệt đuổi theo sau. */
function arc(): Geo {
  const at = (r: number, y = 0) => (a: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r], g = new THREE.PlaneGeometry(1, 1, 3, 60), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const t = uv.getY(i), a = -t * 5.6, r = 0.5 + uv.getX(i) * 0.5; p.setXYZ(i, Math.sin(a) * r, 0.06 * uv.getX(i), Math.cos(a) * r); }
  return join([tag(g, K.veil), tube(arcOf(28, 0.25, -3.8, at(1, 0.06)), [0, 0.05, 0.036, 0.02, 0], K.pale, 5), tube(arcOf(20, 0.12, -2.4, at(0.78, 0.03)), [0, 0.03, 0.02, 0], K.body, 5)]);
}
function whirl(): Geo {
  const parts: Geo[] = [];
  for (const o of [0, TAU / 3, (TAU * 2) / 3]) { const f = (k: number) => arcOf(16, o, o + 4.4, (a, t): P3 => { const r = (0.62 + 0.38 * Math.sin(t * 2.6)) * k; return [Math.cos(a) * r, 0.06 + t * 0.62, Math.sin(a) * r]; }); parts.push(strip(f(1), (t) => 0.2 * Math.sin(Math.PI * (0.08 + t * 0.9)), [0.4, 0, 0.2], K.veil, 40), tube(f(1.02), [0, 0.014, 0.016, 0.01, 0], K.pale, 5)); }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.5 + ((i * 7) % 10) * 0.06; parts.push(put(kite(0.058, 0.17, 0.02, i % 3 ? K.body : K.pale, 0.6, 0.02), [Math.cos(a) * r, 0.05 + ((i * 3) % 10) * 0.068, Math.sin(a) * r], [i * 1.3, a, i * 0.7])); }
  return join(parts);
}
function wolf(): Geo {
  const mane = ring(9, (a, i) => cone(0.07, 0.42, [Math.sin(a) * 0.13, 0.72 + Math.cos(a) * 0.12, 0.42], [-1.9 + Math.cos(a) * 0.5, Math.sin(a) * 0.6, 0], i % 3 ? K.body : K.pale, 4));
  return join([
    tube([[0, 0.5, -0.55], [0, 0.52, -0.2], [0, 0.56, 0.18], [0, 0.66, 0.46]], [0.12, 0.15, 0.21, 0.16]), ball(0.155, [0, 0.76, 0.62], [0.95, 0.9, 1.1]), tube([[0, 0.76, 0.68], [0, 0.745, 0.86], [0, 0.725, 1.03]], [0.1, 0.07, 0.045]), tube([[0, 0.68, 0.68], [0, 0.61, 0.82], [0, 0.56, 0.95]], [0.07, 0.045, 0.02]), ball(0.035, [0, 0.75, 1.05], [1, 0.8, 1], K.dark, 6), ...mane,
    ...both((s) => [cone(0.06, 0.22, [s * 0.09, 0.95, 0.55], [-0.35, 0, s * -0.18], K.body, 5, 0.5), ball(0.028, [s * 0.075, 0.8, 0.735], [1.3, 0.7, 1], K.gold, 6), cone(0.018, 0.09, [s * 0.035, 0.665, 0.97], [Math.PI, 0, 0], K.pale, 4),
      tube([[s * 0.13, 0.5, 0.3], [s * 0.15, 0.4, 0.56], [s * 0.14, 0.38, 0.9]], [0.09, 0.055, 0.04]), tube([[s * 0.12, 0.5, -0.42], [s * 0.15, 0.32, -0.68], [s * 0.14, 0.24, -1.02]], [0.12, 0.06, 0.035]), ball(0.05, [s * 0.14, 0.37, 0.93], [1, 0.7, 1.4], K.pale, 6)]),
    tube([[0, 0.56, -0.5], [0, 0.68, -0.78], [0, 0.64, -1.12], [0, 0.76, -1.45]], [0.05, 0.12, 0.11, 0.005]), strip([[0, 0.6, -0.4], [0, 0.6, -1.4], [0, 0.45, -2.6]], (t) => 0.7 * (1 - t), [0, 1, 0]), strip([[0, 0.6, -0.4], [0, 0.6, -1.4], [0, 0.45, -2.6]], (t) => 0.5 * (1 - t), [1, 0, 0]),
  ]);
}
// ───────────── Thương ─────────────
/** Rồng nước: thân rồng chung, vảy và sừng tách loại bề mặt. */
function serpent(): Geo {
  const g = tag(dragonGeometry(), K.scale), uv = g.attributes.uv, k = g.attributes.aK as THREE.BufferAttribute;
  for (let i = 0; i < k.count; i++) if (uv.getX(i) > 1.5) k.setX(i, K.pale); else if (uv.getX(i) > 0.95) k.setX(i, K.body);
  const beard = both((s) => [tube([[s * 0.12, -0.02, 0.55], [s * 0.4, 0.05, 0.5], [s * 0.62, 0.15, -0.1], [s * 0.7, 0.1, -0.8]], [0.02, 0.025, 0.018, 0], K.pale, 5), ball(0.06, [s * 0.16, 0.16, 0.12], [1, 0.8, 1.2], K.gold, 8)]);
  return join([g, ...beard]);
}
function spear(): Geo {
  return join([
    tube([[0, 0, -1.25], [0, 0, 0], [0, 0, 0.72]], [0.045, 0.055, 0.055], K.dark, 7), shardOf(0.19, 0.05, 0.48, [0, 0, 1.12]), shardOf(0.05, 0.19, 0.36, [0, 0, 1.02]), ball(0.075, [0, 0, 0.7], [1, 1, 0.8], K.gold, 8), ...ring(7, (a) => cone(0.035, 0.32, [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.5], [-1.75, 0, a], K.body, 4)),
    strip([[0, 0, 0.9], [0, 0, -1.4], [0, 0, -4.2]], (t) => 1.5 * (1 - t * 0.45), [0, 1, 0], K.rainbow, 30), strip([[0, 0, 0.9], [0, 0, -1.4], [0, 0, -4.2]], (t) => 1 * (1 - t * 0.45), [1, 0, 0], K.rainbow, 30),
  ]);
}
// ───────────── Trọng khí ─────────────
/** Mặt cắt ngọn sóng đang đổ: xa dần, cao dần rồi cuộn về trước. */
const CREST: readonly (readonly [number, number])[] = [[0.2, 0], [0.48, 0.05], [0.7, 0.17], [0.86, 0.38], [0.94, 0.58], [1.02, 0.66], [1.1, 0.6], [1.12, 0.47], [1.06, 0.4]];
function breaker(cols: number, f: (u: number, r: number, y: number) => P3, foam: number): Geo[] {
  const cell = (rows: [number, number], k: number): Geo => {
    const g = new THREE.PlaneGeometry(1, 1, cols, rows[1] - rows[0]), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const u = uv.getX(i), j = Math.round(uv.getY(i) * (rows[1] - rows[0])) + rows[0], [r, y] = CREST[j], tall = (0.55 + 0.45 * Math.sin(Math.PI * u)) * (0.86 + 0.14 * Math.sin(u * 23)); p.setXYZ(i, ...f(u, r, y * tall)); uv.setY(i, j / (CREST.length - 1)); }
    return tag(g, k);
  };
  const drops = Array.from({ length: 16 }, (_, i) => { const u = (i + 0.5) / 16, [x, y, z] = f(u, 1.06 + ((i * 5) % 7) * 0.035, 0.62 + ((i * 3) % 5) * 0.075); return ball(0.02 + ((i * 7) % 4) * 0.008, [x, y, z], [1, 1.2, 1], i % 2 ? foam : K.wet, 6); });
  return [cell([0, 5], K.wet), cell([5, 8], foam), ...drops];
}
const bloodsea = (): Geo => { const half = 0.98; return join([...breaker(34, (u, r, y) => { const a = (u - 0.5) * 2 * half; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, K.pale), put(tag(new THREE.RingGeometry(0.1, 0.95, 30, 3, Math.PI / 2 - half, half * 2), K.veil, 0.35), [0, 0.03, 0], [-Math.PI / 2, Math.PI, 0])]); };
const surge = (): Geo => join(breaker(22, (u, r, y) => [(u - 0.5) * 2.2, y, r * 0.95 - 0.7 - Math.abs(u - 0.5) * 0.5], K.pale));
function scythe(): Geo {
  const blade: [number, number][] = [[-0.05, 0.86], [0, 0.95], [0.16, 1.0], [0.34, 0.98], [0.5, 0.87], [0.62, 0.68], [0.68, 0.46], [0.56, 0.62], [0.42, 0.74], [0.26, 0.81], [0.1, 0.83], [-0.04, 0.8]], edge: P3[] = [[0.68, 0, 0.46], [0.56, 0, 0.62], [0.42, 0, 0.74], [0.26, 0, 0.81], [0.1, 0, 0.83], [0, 0, 0.8]];
  const g = new THREE.PlaneGeometry(1, 1, 3, 40), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const t = uv.getY(i), a = 0.35 - t * 3.6, r = 0.46 + uv.getX(i) * 0.54; p.setXYZ(i, Math.sin(a) * r, 0.02, Math.cos(a) * r); }
  return join([tag(g, K.veil), put(plate(blade, 0.02, K.body, 0.012), [0, 0, 0], [Math.PI / 2, 0, 0]), tube(edge, [0, 0.012, 0.016, 0.014, 0.01], K.pale, 5), tube([[0, 0, 0.02], [0, 0, 0.5], [0, 0, 0.93]], [0.017, 0.015, 0.018], K.dark, 6), ball(0.035, [0, 0, 0.86], [1, 1, 1], K.pale, 8), ...[0.7, 0.76].map((z) => cone(0.016, 0.1, [-0.04, 0, z], [0, 0, 1.4], K.pale, 4))]);
}
// ───────────── Pháp trượng ─────────────
/** Đốm lửa hình đuôi cáo cuộn, chóp trắng. */
const flame = (): Geo => join([tube([[0, -0.5, 0], [0.1, -0.28, 0], [-0.02, 0.02, 0], [-0.1, 0.24, 0]], [0.04, 0.24, 0.27, 0.2], K.body, 9, [0, 0.6]), tube([[-0.1, 0.24, 0], [-0.06, 0.45, 0], [0.12, 0.62, 0], [0.24, 0.62, 0]], [0.2, 0.14, 0.06, 0], K.pale, 9, [0.6, 1]), ...fire(1.05, 1.5, [0, -0.62, 0])]);
function petalsOf(rows: readonly (readonly [number, number, number, number, number])[], shut: number): Geo[] {
  return rows.flatMap(([n, l, w, tilt, k]) => ring(n, (a, i) => { const p = kite(w, l, 0.07, k, 0.42, 0.04), q = kite(w * 0.8, l * 0.8, 0.07, k, 0.42, 0.04), yaw = a + (n % 2) * 0.3 + i * 0.001; put(p, [0, 0.02, 0], [-tilt, yaw, 0]); put(q, [0, 0, 0], [-shut, yaw, 0]); p.setAttribute('aBud', q.attributes.position.clone()); p.computeVertexNormals(); return p; }));
}
const icelotus = (): Geo => join([...petalsOf([[10, 1, 0.2, 0.2, K.body], [8, 0.78, 0.18, 0.62, K.body], [6, 0.55, 0.13, 1.05, K.pale]], 1.42), cone(0.1, 0.5, [0, 0.25, 0], [0, 0, 0], K.pale, 6), put(disc(1.25), [0, 0.05, 0], [-Math.PI / 2, 0, 0])]);
const icepetals = (): Geo => join(ring(14, (a, i) => put(kite(0.075, 0.5, 0.05, i % 2 ? K.pale : K.body, 0.35), [Math.sin(a) * 0.5, 0.1 + (i % 3) * 0.06, Math.cos(a) * 0.5], [-0.22, a, 0])));
const starLine = (r: number, inner = 0.42): [number, number][] => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * TAU) / 10, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
const star = (): Geo => join([plate(starLine(0.62), 0.12, K.pale, 0.09), put(disc(1.05), [0, 0, 0.02]), strip([[0, 0.1, 0], [0, 2, 0], [0, 4.6, 0]], (t) => 0.7 * (1 - t), [0, 0, 1]), strip([[0, 0.1, 0], [0, 2, 0], [0, 4.6, 0]], (t) => 0.5 * (1 - t), [1, 0, 0])]);
/** Bắc Đẩu, tọa độ từng sao trên mặt đất: bốn sao gáo rồi ba sao cán. */
export const DIPPER: readonly (readonly [number, number])[] = [[-0.95, 0.52], [-0.88, -0.12], [-0.3, -0.26], [-0.2, 0.24], [0.22, 0.34], [0.62, 0.5], [1.02, 0.2]];
const dipper = (): Geo => join([...DIPPER.map(([x, z], i) => put(plate(starLine(0.17), 0.02, K.pale, 0.015, i / 7), [x, 0.1, z], [-Math.PI / 2, 0, 0])), ...DIPPER.slice(1).map(([x, z], i) => { const [a, b] = DIPPER[i]; return tube([[a, 0.09, b], [(a + x) / 2, 0.09, (b + z) / 2], [x, 0.09, z]], [0.022, 0.022, 0.022], K.body, 5, [i / 7, (i + 1) / 7]); }), put(disc(1.35), [0, 0.05, 0.12], [-Math.PI / 2, 0, 0], [1, 0.62, 1])]);
/** Chữ 山 nét bút lông: ruột mực, viền sáng. Dựng đứng, mặt chữ quay về người viết (−Z). */
function glyph(): Geo {
  const strokes: [number, number][][] = [[[-0.14, -0.6], [0.14, -0.6], [0.17, 0.2], [0.15, 0.78], [0.02, 0.98], [-0.17, 0.82], [-0.16, 0.2]], [[-0.84, -0.6], [-0.6, -0.6], [-0.56, 0.08], [-0.62, 0.32], [-0.78, 0.4], [-0.88, 0.22]], [[-0.92, -0.82], [0, -0.74], [0.94, -0.86], [0.98, -0.6], [0.3, -0.52], [-0.9, -0.54]], [[0.6, -0.6], [0.84, -0.6], [0.9, 0.3], [0.84, 0.54], [0.66, 0.46], [0.57, 0.1]]];
  return join([...strokes.flatMap((s, i) => [plate(s, 0.1, K.pale, 0.075, i / 4), plate(s, 0.32, K.dark, 0.012, i / 4)]), put(tag(new THREE.TorusGeometry(1.34, 0.035, 6, 48), K.body, 0.1)), put(tag(new THREE.TorusGeometry(1.46, 0.016, 5, 48), K.pale, 0.1)), put(disc(1.4), [0, 0, 0.05])]);
}
function garden(): Geo {
  const g = ring(16, (a, i) => {
    const r = i % 2 ? 0.98 : 0.74, h = 0.13 + ((i * 5) % 4) * 0.025, x = Math.cos(a) * r, z = Math.sin(a) * r, lean = 0.5, head: P3 = [x * 1.04, h, z * 1.04];
    const parts = [tube([[x, -0.01, z], [x * 1.01, h * 0.5, z * 1.01], head], [0.012, 0.01, 0.008], K.pale, 5), ...[0.8, -1.1].map((t) => put(kite(0.028, 0.12, 0.01, K.pale, 0.5, 0.03), [x, h * 0.35, z], [-0.5, a * -1 + t * 1.6, 0])), ...bloom(i % 2 ? 0.115 : 0.09, i % 4 === 1 ? K.rose : K.body).map((q) => put(q, head, [-lean, Math.atan2(-x, -z), 0]))];
    return parts.map((q) => bud(q, (px, py, pz) => [x + (px - x) * 0.12, py * 0.04 - 0.01, z + (pz - z) * 0.12]));
  }).flat();
  return join([...g, put(tag(new THREE.RingGeometry(0.9, 1.06, 48, 1), K.veil, 0.3), [0, 0.03, 0], [-Math.PI / 2, 0, 0]), put(disc(1.1), [0, 0.025, 0], [-Math.PI / 2, 0, 0])]);
}
function roots(): Geo {
  const p = (a: number, r: number, y: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r];
  const parts = ring(7, (a, i) => {
    const h = 0.72 + (i % 3) * 0.12, pts = [p(a, 1.02, -0.08), p(a + 0.1, 0.96, h * 0.3), p(a + 0.42, 0.72, h * 0.72), p(a + 0.95, 0.42, h), p(a + 1.6, 0.2, h * 0.86), p(a + 2.3, 0.12, h * 0.62)];
    return [tube(pts, [0.11, 0.1, 0.082, 0.06, 0.036, 0.006], K.bark, 7), tube([p(a, 1, -0.04), p(a - 0.15, 1.18, 0.05), p(a - 0.3, 1.38, -0.05)], [0.08, 0.05, 0.005], K.bark, 5, [0, 0.4]), ...[1, 2, 3].map((j) => { const [x, y, z] = pts[j]; return put(kite(0.07, 0.24, 0.02, K.pale, 0.5, 0.04), [x, y + 0.06, z], [-0.5, a * 2 + j * 1.9, 0]); }).map((q, j) => tag2(q, 0.3 + j * 0.22)), ...[1, 2].map((j) => { const [x, y, z] = pts[j]; return tag2(cone(0.03, 0.15, [x * 1.08, y + 0.04, z * 1.08], [0.9, Math.atan2(x, z), 0], K.bark, 4), 0.25 + j * 0.2); })];
  }).flat();
  return join(parts);
}
const tag2 = (g: Geo, v: number): Geo => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, v); return g; };
// ───────────── Song nhận ─────────────
function firelotus(): Geo { const l = bud(tag(lotusGeometry(), K.body), (x, y, z) => [x * 0.25, y * 1.1 + Math.hypot(x, z) * 0.55, z * 0.25]); return join([l, ...fire(1.1, 1.5, [0, 0.05, 0]), ...ring(6, (a) => fire(0.55, 0.85, [Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55])).flat(), put(disc(1.15), [0, 0.04, 0], [-Math.PI / 2, 0, 0])]); }
function shade(): Geo {
  return join([
    ball(0.15, [0, 1.3, 0.42], [0.95, 1.1, 1], K.dark), cone(0.19, 0.42, [0, 1.36, 0.28], [-1.2, 0, 0], K.dark, 8), shardOf(0.1, 0.018, 0.02, [0, 1.31, 0.565], [0, 0, 0], K.pale), tube([[0, 0.82, -0.08], [0, 1.04, 0.16], [0, 1.2, 0.34]], [0.15, 0.2, 0.12], K.dark), tube([[0, 1.18, 0.3], [0.05, 1.22, -0.1], [-0.05, 1.12, -0.6], [0.06, 1.2, -1.05]], [0.1, 0.05, 0.05, 0.01], K.body, 5),
    strip([[0, 1.2, 0.26], [0, 1.02, -0.2], [0, 0.72, -0.75]], (t) => 0.42 + t * 0.6, [0, 1, 0.4], K.dark), tube([[0.1, 0.84, -0.05], [0.14, 0.62, 0.34], [0.14, 0.14, 0.36]], [0.11, 0.09, 0.05], K.dark), tube([[-0.1, 0.84, -0.05], [-0.13, 0.52, -0.42], [-0.14, 0.26, -0.95]], [0.11, 0.08, 0.04], K.dark),
    ...both((s) => [tube([[s * 0.18, 1.14, 0.3], [s * 0.26, 1.02, 0.55], [s * 0.13, 1.06, 0.86]], [0.08, 0.06, 0.045], K.dark), shardOf(0.045, 0.02, 0.32, [s * 0.12, 1.08, 1.14])]), strip([[0, 0.9, 0], [0, 0.85, -1.2], [0, 0.8, -2.6]], (t) => 0.9 * (1 - t), [0, 1, 0]), strip([[0, 0.9, 0], [0, 0.85, -1.2], [0, 0.8, -2.6]], (t) => 1.3 * (1 - t), [1, 0, 0]),
  ]);
}
function fist(): Geo {
  return join([ball(0.34, [0, 0, 0], [1.05, 0.9, 0.95]), ...[-0.25, -0.085, 0.085, 0.25].flatMap((x, i) => [ball(0.115, [x, 0.13, 0.27], [0.8, 0.95, 1], K.body, 8), ball(0.11, [x, -0.06, 0.32], [0.8, 1, 0.8], i % 2 ? K.pale : K.body, 8), ball(0.1, [x, -0.2, 0.2], [0.8, 0.8, 0.9], K.body, 8)]), ball(0.11, [-0.3, -0.08, 0.2], [0.8, 0.8, 1.7]), tube([[0, 0, -0.2], [0, -0.02, -0.6], [0, -0.04, -1]], [0.24, 0.2, 0.02]), ...ring(4, (a) => strip([[Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.2], [Math.cos(a) * 0.55, Math.sin(a) * 0.55, -0.7], [Math.cos(a) * 0.4, Math.sin(a) * 0.4, -1.9]], (t) => 0.3 * (1 - t), [Math.cos(a), Math.sin(a), 0]))]);
}
/** Đầu hổ há miệng, vằn chữ Vương trên trán. */
function tiger(): Geo {
  const bar = (a: P3, b: P3, r = 0.045): Geo => tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + 0.035], b], [0.008, r, 0.008], K.dark, 5);
  return join([
    ball(0.62, [0, 0.12, 0], [1.02, 0.92, 0.9], K.body, 16), ball(0.27, [0, -0.1, 0.52], [1.25, 0.72, 0.95]), ball(0.075, [0, 0.03, 0.8], [1.4, 0.8, 0.7], K.dark, 8), ball(0.3, [0, -0.3, 0.36], [1.05, 0.75, 0.9], K.dark), ball(0.26, [0, -0.6, 0.34], [1.15, 0.5, 1.15]), ball(0.13, [0, -0.5, 0.5], [0.9, 0.35, 1.3], K.rose, 8),
    bar([-0.24, 0.62, 0.32], [0.24, 0.62, 0.32]), bar([-0.2, 0.5, 0.42], [0.2, 0.5, 0.42]), bar([-0.26, 0.38, 0.47], [0.26, 0.38, 0.47]), bar([0, 0.66, 0.3], [0, 0.34, 0.5]),
    ...both((s) => [ball(0.24, [s * 0.38, -0.18, 0.3], [1, 1, 0.9]), ball(0.15, [s * 0.15, -0.14, 0.66], [1, 0.8, 0.9], K.pale, 9), ball(0.1, [s * 0.25, 0.17, 0.52], [1.25, 0.72, 0.6], K.gold, 9), ball(0.035, [s * 0.24, 0.17, 0.585], [0.8, 1.7, 0.6], K.dark, 6), bar([s * 0.4, 0.33, 0.42], [s * 0.1, 0.23, 0.56], 0.06), ball(0.19, [s * 0.47, 0.62, -0.02], [1, 1.05, 0.5]), ball(0.12, [s * 0.47, 0.62, 0.07], [0.9, 0.95, 0.4], K.dark, 8),
      cone(0.055, 0.34, [s * 0.16, -0.38, 0.66], [Math.PI, 0, s * 0.08], K.pale, 6), cone(0.045, 0.24, [s * 0.13, -0.42, 0.6], [0, 0, 0], K.pale, 6), bar([s * 0.62, 0.12, 0.16], [s * 0.38, 0.04, 0.44]), bar([s * 0.64, -0.08, 0.14], [s * 0.42, -0.08, 0.46]), bar([s * 0.58, -0.28, 0.14], [s * 0.4, -0.2, 0.46]),
      ...[0.9, 0.35, -0.2, -0.75].map((a, i) => cone(0.16, 0.62, [s * Math.cos(a) * 0.62, 0.02 + Math.sin(a) * 0.6, -0.26], [-1.1, s * (0.9 - Math.abs(a) * 0.5), 0], i % 2 ? K.pale : K.body, 5))]),
    put(disc(1.25), [0, 0, -0.35]),
  ]);
}
/** Đuôi giao long nằm ngang, gốc ở tâm, vây đuôi ở đầu kia. */
function tail(): Geo {
  const pts: P3[] = [[0, 0.2, 0.05], [0, 0.26, 0.32], [0, 0.2, 0.6], [0, 0.17, 0.84]], fins = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((z) => cone(0.028, 0.12, [0, 0.3 + 0.1 * (0.5 - Math.abs(z - 0.35)) - z * 0.06, z], [-0.7, 0, 0], K.pale, 4, 0.4)), g = new THREE.PlaneGeometry(1, 1, 3, 40), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const t = uv.getY(i), a = -t * 2.8, r = 0.5 + uv.getX(i) * 0.55; p.setXYZ(i, Math.sin(a) * r, 0.12, Math.cos(a) * r); }
  return join([tag(g, K.veil), tube(pts, [0.12, 0.105, 0.07, 0.03], K.scale, 10), ...fins, ...[-1.05, -0.55, 0, 0.55, 1.05].map((a) => put(kite(0.05, 0.3 - Math.abs(a) * 0.05, 0.015, K.pale, 0.62), [0, 0.17, 0.82], [0, a, 0])), ...[-0.8, 0.8].map((a) => put(kite(0.045, 0.24, 0.015, K.body, 0.62), [0, 0.17, 0.82], [a, 0, 0]))]);
}
// ───────────── Cung ─────────────
function arrow(): Geo {
  const helix = (o: number): P3[] => arcOf(20, o, o + 7.5, (a, t) => [Math.cos(a) * (0.08 + t * 0.2), Math.sin(a) * (0.08 + t * 0.2), 0.7 - t * 2.4]);
  return join([tube([[0, 0, -0.8], [0, 0, 0], [0, 0, 0.7]], [0.026, 0.03, 0.03], K.dark, 6), shardOf(0.13, 0.03, 0.32, [0, 0, 0.82]), shardOf(0.03, 0.13, 0.26, [0, 0, 0.8]), ...ring(3, (a) => put(kite(0.09, 0.42, 0.01, K.body, 0.4), [0, 0, -0.42], [0, Math.PI, a])), ...[0, Math.PI].map((o) => strip(helix(o), (t) => 0.16 * (1 - t) + 0.04, [0, 0, 1], K.veil, 40)), put(disc(0.62), [0, 0, 0.55]), strip([[0, 0, 0.6], [0, 0, -1.4], [0, 0, -3.6]], (t) => 0.75 * (1 - t), [0, 1, 0]), strip([[0, 0, 0.6], [0, 0, -1.4], [0, 0, -3.6]], (t) => 0.75 * (1 - t), [1, 0, 0])]);
}
function hawk(): Geo {
  return join([
    ball(0.14, [0, 0, 0], [1, 0.92, 2.7]), ball(0.105, [0, 0.05, 0.42], [0.95, 0.95, 1.2], K.pale), cone(0.045, 0.17, [0, 0.03, 0.58], [1.95, 0, 0], K.gold, 5), ...[-2, -1, 0, 1, 2].map((i) => put(kite(0.07, 0.52, 0.015, i % 2 ? K.pale : K.body, 0.75), [0, 0, -0.3], [0.05, Math.PI + i * 0.2, 0])),
    ...both((s) => [tube([[s * 0.08, 0.03, 0.14], [s * 0.5, 0.1, 0.24], [s * 0.98, 0.06, 0.1]], [0.07, 0.055, 0.02]), ...Array.from({ length: 10 }, (_, i) => { const t = i / 9, a = Math.PI - s * (0.02 + t * t * 1.15); return put(kite(0.075 + t * 0.012, 0.42 + Math.sin(t * 2.4) * 0.3, 0.012, i % 3 === 2 ? K.pale : K.body, 0.7), [s * (0.12 + t * 0.86), 0.06 - t * 0.02, 0.2 - t * t * 0.08], [0.02, a, 0]); }), ...Array.from({ length: 6 }, (_, i) => put(kite(0.07, 0.24, 0.012, K.dark, 0.6), [s * (0.16 + i * 0.12), 0.1, 0.22], [0.05, Math.PI - s * i * 0.06, 0])),
      ball(0.022, [s * 0.075, 0.08, 0.5], [1, 1, 1], K.dark, 6), tube([[s * 0.08, -0.08, 0.02], [s * 0.11, -0.22, 0.2], [s * 0.11, -0.28, 0.36]], [0.05, 0.03, 0.025], K.gold, 6), ...[-0.35, 0, 0.35].map((a) => cone(0.022, 0.16, [s * 0.11 + a * 0.12, -0.31, 0.43], [1.9, a, 0], K.gold, 4))]),
    strip([[0, 0, -0.5], [0, 0, -1.6], [0, 0, -3]], (t) => 1 * (1 - t), [0, 1, 0]),
  ]);
}
// ───────────── Phi đao ─────────────
/** Quạt sắt xòe nằm ngang, tâm quay ở giữa quạt. */
function fan(): Geo {
  const half = 1.32, n = 12, z0 = -0.55, parts: Geo[] = [], g = new THREE.PlaneGeometry(1, 1, n * 2, 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const j = Math.round(uv.getX(i) * n * 2), a = (uv.getX(i) - 0.5) * 2 * half, r = 0.42 + uv.getY(i) * 0.56; p.setXYZ(i, Math.sin(a) * r, j % 2 ? 0.035 : -0.035, z0 + Math.cos(a) * r); }
  const leaf = tag(g.toNonIndexed(), K.body); leaf.computeVertexNormals(); parts.push(leaf);
  for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2 * half; parts.push(put(tag(new THREE.BoxGeometry(0.028, 0.04, 1.02).translate(0, 0, 0.51), i % n ? K.dark : K.pale), [0, 0, z0], [0, a, 0]), shardOf(0.035, 0.02, 0.12, [Math.sin(a) * 1.05, 0, z0 + Math.cos(a) * 1.05], [0, a, 0])); }
  for (const [a, r, k] of [[-0.62, 0.72, 0.17], [0.05, 0.78, 0.21], [0.72, 0.7, 0.16]]) parts.push(...bloom(k, K.rose).map((q) => put(q, [Math.sin(a) * r, 0.045, z0 + Math.cos(a) * r])));
  const w = new THREE.PlaneGeometry(1, 1, 2, 40), wp = w.attributes.position, wu = w.attributes.uv;
  for (let i = 0; i < wp.count; i++) { const a = -wu.getY(i) * 3.4, r = 0.62 + wu.getX(i) * 0.42; wp.setXYZ(i, Math.sin(a) * r, 0, Math.cos(a) * r); }
  return join([...parts, ball(0.06, [0, 0, z0], [1, 1, 1], K.gold, 8), tag(w, K.veil)]);
}
/** Quả cầu lửa mặt cáo, đuôi lửa phất sau. */
function foxball(): Geo {
  return join([
    ball(0.42, [0, 0, 0], [1.05, 0.96, 1], K.body, 16), ball(0.3, [0, -0.12, 0.17], [1.12, 0.72, 0.92], K.pale), ball(0.045, [0, -0.03, 0.46], [1.2, 0.8, 0.8], K.dark, 6),
    ...both((s) => [cone(0.17, 0.42, [s * 0.27, 0.45, 0.02], [0, 0, s * -0.3], K.body, 5, 0.5), cone(0.09, 0.24, [s * 0.265, 0.42, 0.075], [0, 0, s * -0.3], K.dark, 5, 0.4), put(tag(new THREE.TorusGeometry(0.075, 0.02, 5, 10, Math.PI), K.dark), [s * 0.17, 0.08, 0.385], [0, s * 0.38, 0])]),
    tube([[0, -0.05, -0.36], [0.05, 0.12, -0.66], [-0.05, 0.36, -0.86], [0.06, 0.52, -0.9]], [0.1, 0.16, 0.13, 0.08]), tube([[0.06, 0.52, -0.9], [0.1, 0.64, -0.88], [0.18, 0.74, -0.8]], [0.08, 0.05, 0], K.pale), ...fire(1.5, 1.5, [0, -0.62, 0]),
  ]);
}
const bomb = (): Geo => join([ball(0.36, [0, 0, 0], [1, 1, 1], K.dark, 14), put(tag(new THREE.TorusGeometry(0.365, 0.045, 6, 24), K.body), [0, 0, 0], [Math.PI / 2, 0, 0]), put(tag(new THREE.CylinderGeometry(0.11, 0.13, 0.13, 8), K.gold), [0, 0.38, 0]), tube([[0, 0.42, 0], [0.06, 0.56, 0], [0.2, 0.62, 0]], [0.025, 0.025, 0.02], K.pale, 5), ...ring(5, (a) => cone(0.035, 0.24, [0.22 + Math.cos(a) * 0.09, 0.64 + Math.sin(a) * 0.09, 0], [0, 0, a - Math.PI / 2], K.gold, 4)), ...fire(0.7, 0.8, [0.22, 0.4, 0])]);
const boom = (): Geo => join([...ring(11, (a, i) => { const e = ((i * 7) % 5) * 0.24, r = 0.5; return ball(0.3 + ((i * 3) % 4) * 0.05, [Math.cos(a) * r * Math.cos(e), 0.2 + Math.sin(e) * 0.72, Math.sin(a) * r * Math.cos(e)], [1, 1, 1], K.smoke, 10); }), ball(0.46, [0, 0.62, 0], [1, 1, 1], K.smoke, 12), ...ring(12, (a, i) => { const e = 0.25 + ((i * 5) % 4) * 0.28; return cone(0.06, 1.05, [Math.cos(a) * 0.5 * Math.cos(e), 0.1 + Math.sin(e) * 0.5, Math.sin(a) * 0.5 * Math.cos(e)], [Math.PI / 2 - e, Math.PI / 2 - a, 0], i % 2 ? K.pale : K.gold, 4); })]);

/** Khe đất nứt toác, đá tảng bật nghiêng ra hai bên, lửa đất phụt lên từ giữa. Dài chừng 1.4 theo +Z. */
function rift(): Geo {
  const slab = (w: number, h: number, at: P3, rot: P3): Geo => { const g = put(tag(new THREE.CylinderGeometry(w * 0.5, w, h, 5).rotateY(h * 7).scale(1, 1, 0.6).translate(0, h * 0.42, 0).toNonIndexed(), K.bark), at, rot); g.computeVertexNormals(); return g; };
  const zig: (readonly [number, number])[] = [[-0.1, -0.75], [0.12, -0.45], [-0.06, -0.15], [0.14, 0.2], [-0.04, 0.5], [0.06, 0.8]], crack = [...zig.map(([x, z]) => [x - 0.13 * (1 - Math.abs(z)), z] as const), ...[...zig].reverse().map(([x, z]) => [x + 0.13 * (1 - Math.abs(z) * 0.6), z] as const)];
  const g = [...both((s) => [slab(0.26, 0.95, [0.34 * s, 0, 0.28], [0.1, 0, -0.52 * s]), slab(0.2, 0.62, [0.4 * s, 0, -0.18], [-0.1, 0.4, -0.72 * s]), slab(0.15, 0.4, [0.3 * s, 0, -0.55], [0, 0.9, -0.6 * s]), slab(0.12, 0.3, [0.62 * s, 0, 0.5], [0.3, 0.2, -0.95 * s])]), put(plate(crack, 0.03, K.gold, 0.01), [0, 0.05, 0], [Math.PI / 2, 0, 0])];
  for (const x of g) bud(x, (a, y, z) => [a * 0.4, y * 0.05 - 0.2, z * 0.6]);
  return join([...g, ...fire(0.5, 1, [0, 0, 0.3]), ...fire(0.42, 0.75, [0.04, 0, -0.25])]);
}
/** Đầu rắn há miệng kéo theo thân dài, mỗi mũi thương là một lần rắn mổ. */
function viper(): Geo {
  const body: P3[] = [[0, 0, 0], [0.24, 0.02, -0.4], [-0.24, 0.04, -0.85], [0.2, 0, -1.3], [-0.08, 0, -1.8]];
  return join([ball(0.2, [0, 0.06, 0.12], [1.15, 0.62, 1.35], K.scale, 10), cone(0.17, 0.42, [0, 0.12, 0.42], [Math.PI / 2 - 0.22, 0, 0], K.scale, 7, 0.55), cone(0.14, 0.36, [0, -0.1, 0.34], [Math.PI / 2 + 0.42, 0, 0], K.body, 7, 0.5), ...both((s) => [cone(0.028, 0.2, [0.08 * s, 0, 0.5], [Math.PI, 0, 0], K.pale, 5), ball(0.04, [0.13 * s, 0.17, 0.26], [1, 1, 1], K.pale, 6)]), tube(body, [0.11, 0.1, 0.08, 0.05, 0.01], K.scale, 8), strip(body, (t) => 0.75 * (1 - t), [0, 1, 0]), strip(body, (t) => 0.6 * (1 - t), [1, 0, 0])]);
}

/** Số thứ tự của hình đi theo gói tin tỷ thí: chỉ thêm vào cuối. */
export const SHAPES = { moon, crystal, slit, claw, gourd, echo, arc, whirl, wolf, serpent, spear, bloodsea, surge, scythe, flame, icelotus, icepetals, star, dipper, glyph, garden, roots, firelotus, shade, fist, tiger, tail, arrow, hawk, fan, foxball, bomb, boom, rift, viper } as const;
