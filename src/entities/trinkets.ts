import * as THREE from 'three';
import type { CharacterModel } from './CharacterModels';
import type { JointName } from './clips';
import { at, merge, type Part } from './parts';

/** Món riêng của từng nhân vật, trùm và người giao việc, gắn thêm lên mẫu làm sẵn để không ai giống ai. */
export const TRINKETS = ['fox', 'antler', 'hat', 'bloom', 'phoenix', 'wings', 'beard', 'wood', 'books', 'zither', 'herbs', 'moon', 'flags', 'skulls', 'ice', 'flame', 'drums', 'halo', 'swords', 'lamp', 'sun', 'mian', 'topknot', 'blindfold', 'mask'] as const;
export type Trinket = (typeof TRINKETS)[number];
type V = [number, number, number];
type Add = (joint: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) => THREE.Mesh;
export interface TrinketInput { model: CharacterModel; joints: Record<JointName, THREE.Bone>; add: Add; metal: THREE.Material; plain: THREE.Material; glow: THREE.Material; accent: number; gold: number; hair: number; /** Màu lông cánh và lòng cờ. */ plume: number }
/** Phần tự chuyển động: đung đưa quanh gốc, hoặc xoay chậm sau lưng. */
export interface Mover { o: THREE.Object3D; sway: number; spin: number; phase: number }

const PI = Math.PI;
/** Ống cong thon dần theo một đường, dùng cho sừng, đuôi, râu. w là bề dày theo quãng đường 0..1. */
function taper(points: V[], w: (t: number) => number, seg = 18, side = 8, flat = 1): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(path, seg, 1, side, false), p = g.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    path.getPointAt(i / seg, c); const k = Math.max(0.0004, w(i / seg));
    for (let j = 0; j <= side; j++) { const n = i * (side + 1) + j; v.fromBufferAttribute(p, n).sub(c); v.multiplyScalar(k); v.x *= flat; v.add(c); p.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
/** Tấm mỏng cắt theo đường viền, dày một chút và vát mép. */
function plate(draw: (s: THREE.Shape) => void, depth = 0.004): THREE.BufferGeometry {
  const s = new THREE.Shape(); draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -depth / 2);
}
const feather = (len: number, w: number): THREE.BufferGeometry => plate((s) => { s.moveTo(-w * 0.2, 0); s.bezierCurveTo(-w, len * 0.35, -w * 0.9, len * 0.8, 0, len); s.bezierCurveTo(w * 0.75, len * 0.85, w * 0.8, len * 0.35, w * 0.2, 0); s.closePath(); });
const crystal = (h: number, r: number): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r * 0.72, r, h * 0.72, 6).translate(0, h * 0.36, 0).toNonIndexed(), t = new THREE.ConeGeometry(r * 0.72, h * 0.28, 6).translate(0, h * 0.86, 0).toNonIndexed(), m = merge([[g, 0xffffff], [t, 0xffffff]]); m.computeVertexNormals(); return m; };
const box = (x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z);
const ball = (r: number, a = 14, b = 10): THREE.BufferGeometry => new THREE.SphereGeometry(r, a, b);
const rod = (r: number, h: number, n = 10): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, h, n);
const ringOf = (n: number, r: number, make: (i: number, a: number) => Part[]): Part[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2; return make(i, a).map(([g, c]): Part => [g.translate(0, r, 0).rotateZ(-a), c]); }).flat();

/** Tầm mắt so với tâm đầu của mẫu đội nón rộng vành. */
const BLIND = 0.012;
/** Gắn một món lên nhân vật. Mọi khối dựng sẵn lúc tạo người, không tạo thêm lúc chơi. */
export function trinket(kind: Trinket, o: TrinketInput): Mover[] {
  const { model, joints, add, metal, plain, glow, accent, gold, hair, plume } = o, b = model.bind, movers: Mover[] = [];
  // Tâm đầu, đỉnh đầu, lưng và cằm trong hệ của từng khớp
  const hy = model.headY - b.head.y, hz = (model.ready?.crown?.z ?? 0) * 0.35 - b.head.z, up = b.shL.y - b.chest.y, [wx, , , wy] = model.waist;
  const head = (l: Part[], m: THREE.Material, y = 0, z = 0): void => { add(joints.head, merge(l).translate(0, hy + y, hz + z), m); };
  const group = (joint: THREE.Object3D, x: number, y: number, z: number, sway: number, spin: number, phase = 0): THREE.Group => { const g = new THREE.Group(); g.position.set(x, y, z); joint.add(g); movers.push({ o: g, sway, spin, phase }); return g; };
  switch (kind) {
    case 'fox': {
      const ear = (s: number): Part[] => [[at(new THREE.ConeGeometry(0.036, 0.115, 4).scale(1, 1, 0.42), s * 0.07, 0.135, 0, 0, 0, -s * 0.24), hair], [at(new THREE.ConeGeometry(0.02, 0.08, 4).scale(1, 1, 0.3), s * 0.068, 0.128, 0.0115, 0, 0, -s * 0.24), 0xf0a8a0]];
      head([...ear(1), ...ear(-1)], plain);
      for (let i = 0; i < 5; i++) {
        const k = i - 2, g = group(joints.hips, 0, wy * 0.35, -0.1, 0.07, 0, i * 1.3), x = k * 0.17, h = 0.62 - Math.abs(k) * 0.13, w = (t: number): number => 0.07 * Math.sin(PI * Math.min(1, t * 0.86 + 0.1)) ** 0.8 * (t > 0.97 ? 0.3 : 1);
        const pts: V[] = [[0, 0, 0], [x * 0.55, -0.06, -0.2], [x * 1.15, h * 0.32, -0.38], [x * 1.7, h * 0.78, -0.36], [x * 1.95, h * 1.08, -0.22]], t = taper(pts, w, 20, 9), q = merge([[t, hair]]), c = q.attributes.color as THREE.BufferAttribute, p = q.attributes.position as THREE.BufferAttribute, tip = new THREE.Color(accent), base = new THREE.Color(hair), e = new THREE.Vector3(...pts[4]);
        for (let j = 0; j < p.count; j++) { const d = Math.hypot(p.getX(j) - e.x, p.getY(j) - e.y, p.getZ(j) - e.z), m = base.clone().lerp(tip, THREE.MathUtils.smoothstep(0.34 - d, 0, 0.2)); c.setXYZ(j, m.r, m.g, m.b); }
        add(g, q, plain);
      }
      break;
    }
    case 'antler': {
      const one = (s: number): Part[] => { const f = (l: V[], r: number): Part => [taper(l.map(([x, y, z]): V => [x * s, y, z]), (t) => r * (1 - t * 0.85), 14, 7), gold]; return [f([[0.05, 0.08, 0.03], [0.09, 0.15, 0.0], [0.13, 0.23, -0.05], [0.12, 0.33, -0.08]], 0.014), f([[0.09, 0.155, 0], [0.145, 0.19, 0.03], [0.165, 0.245, 0.04]], 0.009), f([[0.125, 0.235, -0.05], [0.175, 0.27, -0.07], [0.185, 0.325, -0.07]], 0.008)]; };
      head([...one(1), ...one(-1)], metal);
      break;
    }
    case 'hat': {
      const n = 28, l: Part[] = [[new THREE.ConeGeometry(0.31, 0.155, n, 1, true).translate(0, 0.0775, 0), 0xb99a62], [new THREE.ConeGeometry(0.305, 0.15, n, 1, true).translate(0, 0.072, 0).scale(-1, 1, 1), 0x6e5936], [at(new THREE.TorusGeometry(0.31, 0.006, 6, 40), 0, 0, 0, PI / 2), 0x8a6d3e]];
      for (const r of [0.22, 0.13]) l.push([at(new THREE.TorusGeometry(r, 0.003, 5, 36), 0, 0.155 * (1 - r / 0.31) + 0.002, 0, PI / 2), 0x8a6d3e]);
      head(l, plain, 0.09, -0.01);
      break;
    }
    case 'mask': {
      // Mặt nạ gỗ ngọc che kín mặt: vỏ cong theo khuôn mặt thật, khe mắt, viền vàng và ngọc giữa trán
      const p = model.pieces[0].position, y = model.headY - 0.012; let z1 = -9;
      for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 0.05 && Math.abs(p[i]) < 0.03) z1 = Math.max(z1, p[i + 2]);
      const W = 0.086, H = 0.116, D = 0.1, on = (x: number, h: number): number => D * Math.sqrt(Math.max(0, 1 - (x / W) ** 2 - (h / H) ** 2)), l: Part[] = [[new THREE.SphereGeometry(1, 26, 18, PI * 0.12, PI * 0.76, PI * 0.1, PI * 0.8).rotateY(PI).scale(W, H, D), 0xdfe8d4]];
      l[0][0].computeBoundingBox(); if ((l[0][0].boundingBox as THREE.Box3).max.z < 0.05) l[0][0].rotateY(PI);
      for (const s of [-1, 1]) {
        l.push([at(ball(0.017).scale(1, 0.34, 0.5), s * 0.034, 0.016, on(0.034, 0.016) - 0.003, 0, s * 0.4, s * 0.2), 0x14201a]);
        l.push([taper([[s * 0.012, 0.034, on(0.012, 0.034)], [s * 0.036, 0.046, on(0.036, 0.046)], [s * 0.066, 0.036, on(0.066, 0.036)]], (t) => 0.0035 * (1 - t * 0.7), 10, 6), gold]);
        l.push([taper([[s * 0.05, -0.012, on(0.05, -0.012)], [s * 0.044, -0.044, on(0.044, -0.044)], [s * 0.02, -0.07, on(0.02, -0.07)]], (t) => 0.003 * (1 - t * 0.6), 10, 6), accent]);
      }
      l.push([at(ball(0.0085), 0, 0.058, on(0, 0.058)), accent], [at(ball(0.012).scale(1, 0.26, 0.5), 0, -0.052, on(0, -0.052) - 0.003), 0x8a2c24]);
      add(joints.head, merge(l).translate(-b.head.x, y - b.head.y, z1 + 0.023 - D - b.head.z), plain);
      break;
    }
    case 'blindfold': {
      // Dải lụa bịt mắt, hai đuôi buông sau gáy
      // Đo vòng đầu ngang tầm mắt trên lưới thật để dải lụa ôm sát mặt
      const p = model.pieces[0].position, y = model.headY + BLIND; let x = 0, z0 = 9, z1 = -9;
      for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 0.022 && Math.abs(p[i]) < 0.13) { x = Math.max(x, Math.abs(p[i])); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
      const r = (z1 - z0) / 2 + 0.005, band = new THREE.CylinderGeometry(1, 1, 0.04, 36, 1, true).scale(x + 0.005, 1, r);
      add(joints.head, merge([[band, accent], [at(ball(0.017), 0, 0, -r), accent], [at(box(0.022, 0.2, 0.004), 0.016, -0.1, -r - 0.01, 0.12, 0, 0.1), accent], [at(box(0.022, 0.17, 0.004), -0.016, -0.085, -r - 0.01, 0.12, 0, -0.14), accent]]).translate(-b.head.x, y - b.head.y, (z0 + z1) / 2 - b.head.z), plain);
      break;
    }
    case 'topknot': head([[at(ball(0.044).scale(1, 0.9, 1), 0, 0.165, -0.02), hair], [at(new THREE.TorusGeometry(0.03, 0.008, 6, 20), 0, 0.135, -0.02, PI / 2), accent], [at(rod(0.004, 0.19, 6), 0, 0.165, -0.02, 0, 0, PI / 2), gold]], metal); break;
    case 'bloom': {
      const flower = (x: number, y: number, z: number, r: number): Part[] => { const l: Part[] = []; for (let i = 0; i < 6; i++) l.push([ball(r * 0.52, 8, 6).scale(1, 0.34, 0.66).translate(r * 0.6, 0, 0).rotateY((i / 6) * PI * 2).rotateX(PI / 2 - 0.2).rotateY(1.15).translate(x, y, z), accent]); l.push([at(ball(r * 0.28, 8, 6), x + r * 0.2, y, z + r * 0.1), gold]); return l; };
      head([...flower(0.105, 0.085, 0.035, 0.036), ...flower(0.1, 0.135, 0.0, 0.028), ...flower(0.112, 0.04, 0.0, 0.024)], plain);
      const g = group(joints.head, 0.118, hy + 0.03, hz + 0.02, 0.16, 0), l: Part[] = [];
      for (const k of [0, 1, 2]) for (let i = 0; i < 5 - k; i++) l.push([at(ball(0.0055, 7, 6), 0, -0.02 - i * 0.021, (k - 1) * 0.016), i === 4 - k ? accent : gold]);
      add(g, merge(l), metal);
      break;
    }
    case 'phoenix': {
      const l: Part[] = [];
      for (let k = -3; k <= 3; k++) l.push([feather(0.2 - Math.abs(k) * 0.024, 0.026).rotateX(-0.28).rotateZ(-k * 0.36).translate(0, 0.1, -0.06), k % 2 ? accent : gold], [at(ball(0.0075, 8, 6), Math.sin(k * 0.36) * (0.17 - Math.abs(k) * 0.02), 0.1 + Math.cos(k * 0.36) * (0.17 - Math.abs(k) * 0.02), -0.098), k % 2 ? gold : accent]);
      l.push([at(new THREE.TorusGeometry(0.088, 0.006, 6, 30, PI), 0, 0.075, 0.035, -0.9), gold], [at(ball(0.013, 10, 8), 0, 0.11, 0.105), accent]);
      head(l, metal);
      for (const s of [-1, 1]) { const g = group(joints.head, s * 0.125, hy + 0.09, hz - 0.01, 0.18, 0, s); add(g, merge(Array.from({ length: 6 }, (_, i): Part => [at(ball(i === 5 ? 0.009 : 0.005, 7, 6), 0, -i * 0.022, 0), i === 5 ? accent : gold])), metal); }
      break;
    }
    case 'wings':
      for (const s of [-1, 1]) {
        const g = group(joints.chest, s * 0.05, up - 0.08, -0.27, 0.1, 0, 0), l: Part[] = [];
        for (let i = 0; i < 9; i++) l.push([feather(0.78 - i * 0.055, 0.052).rotateZ(-0.42 - i * 0.2).translate(0.1 + i * 0.012, 0.05 - i * 0.012, i * 0.006), i % 3 === 2 ? accent : plume]);
        for (let i = 0; i < 6; i++) l.push([feather(0.34 - i * 0.025, 0.045).rotateZ(-0.36 - i * 0.26).translate(0.07, 0.04, 0.034 + i * 0.004), plume]);
        const q = merge(l); if (s < 0) { q.scale(-1, 1, 1); const p = q.attributes.position as THREE.BufferAttribute, nn = q.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 3) for (const a of [p, nn]) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, x, y, z); } }
        add(g, q, plain);
      }
      break;
    case 'beard': {
      // Râu dài ba chòm và ria rủ, bám vào cằm
      const cz = 0.105 - b.head.z, y0 = hy - 0.075, l: Part[] = [[taper([[0, y0 + 0.012, cz - 0.03], [0, y0 - 0.07, cz + 0.012], [0, y0 - 0.17, cz + 0.02], [0, y0 - 0.29, cz + 0.004]], (t) => 0.034 * (1 - t) ** 0.7 + 0.001, 14, 9), hair]];
      for (const s of [-1, 1]) l.push([taper([[s * 0.01, y0 + 0.034, cz + 0.006], [s * 0.034, y0 + 0.022, cz + 0.004], [s * 0.046, y0 - 0.04, cz], [s * 0.044, y0 - 0.12, cz + 0.004]], (t) => 0.0085 * (1 - t) ** 0.6 + 0.0006, 12, 6), hair]);
      add(joints.head, merge(l), plain);
      break;
    }
    case 'wood': {
      const l: Part[] = []; for (let i = 0; i < 13; i++) { const r = i < 6 ? 0.055 : 0.115, a = i * (i < 6 ? 1.05 : 0.9); l.push([at(new THREE.CylinderGeometry(0.026, 0.03, 0.72 + (i % 4) * 0.05, 7), Math.cos(a) * r, 0, Math.sin(a) * r * 0.72, 0, 0, 0.02 * ((i % 3) - 1)), [0x5e4128, 0x735033, 0x4a3320][i % 3]]); }
      for (const y of [-0.2, 0.2]) l.push([at(new THREE.TorusGeometry(0.145, 0.009, 6, 26).scale(1, 0.76, 1), 0, y, 0, PI / 2), 0xb09460]);
      add(joints.chest, merge(l).rotateZ(PI / 2 - 0.16).translate(0, up - 0.12, -0.36), plain);
      break;
    }
    case 'books': {
      const l: Part[] = [[box(0.34, 0.02, 0.17), 0x5a3d24], [box(0.34, 0.02, 0.17).translate(0, 0.42, 0), 0x5a3d24], [box(0.33, 0.012, 0.16).translate(0, 0.21, 0), 0x6e4c2e]]; for (const x of [-0.16, 0.16]) for (const z of [-0.075, 0.075]) l.push([rod(0.009, 0.62, 7).translate(x, 0.24, z), 0x8a6a40]);
      const cover = [0x2f4f6a, 0x7a2c24, 0x3f6a4a, 0xb08a44, 0x4a3a66]; for (const y of [0.02, 0.225]) for (let i = 0; i < 6; i++) l.push([box(0.042, 0.13 + (i % 3) * 0.018, 0.12).translate(-0.122 + i * 0.049, y + 0.075, 0), cover[(i + (y > 0.1 ? 2 : 0)) % 5]]);
      for (let i = 0; i < 3; i++) l.push([at(rod(0.02, 0.36, 10), 0, 0.455 + i * 0.012, -0.05 + i * 0.05, 0, 0, PI / 2), 0xe6d6ae]);
      l.push([at(new THREE.ConeGeometry(0.3, 0.06, 4, 1).rotateY(PI / 4).scale(1, 1, 0.6), 0, 0.58, 0), 0x3a4a44]);
      add(joints.chest, merge(l).translate(0, up - 0.46, -0.31), plain);
      break;
    }
    case 'zither': {
      const l: Part[] = [[plate((s) => { s.moveTo(-0.075, -0.52); s.lineTo(0.075, -0.52); s.bezierCurveTo(0.08, -0.2, 0.052, -0.12, 0.07, 0.1); s.bezierCurveTo(0.082, 0.26, 0.07, 0.42, 0.05, 0.52); s.lineTo(-0.05, 0.52); s.bezierCurveTo(-0.07, 0.42, -0.082, 0.26, -0.07, 0.1); s.bezierCurveTo(-0.052, -0.12, -0.08, -0.2, -0.075, -0.52); s.closePath(); }, 0.045), 0x5c2a18], [box(0.13, 0.014, 0.02).translate(0, 0.4, -0.032), gold], [box(0.13, 0.014, 0.02).translate(0, -0.46, -0.032), gold]];
      for (let i = 0; i < 7; i++) l.push([box(0.0016, 0.86, 0.0016).translate(-0.045 + i * 0.015, -0.03, -0.04), 0xf2e8cc]);
      for (let i = 0; i < 9; i++) l.push([at(ball(0.005, 6, 5), 0.058, -0.32 + i * 0.075, -0.026), 0xf6f0dc]);
      add(joints.chest, merge(l).rotateZ(0.62).translate(0, up - 0.2, -0.31), metal);
      break;
    }
    case 'herbs': {
      const l: Part[] = [[new THREE.CylinderGeometry(0.17, 0.12, 0.34, 18, 1, true), 0xa88650], [at(new THREE.TorusGeometry(0.17, 0.012, 6, 28), 0, 0.17, 0, PI / 2), 0x7c5e34], [new THREE.CylinderGeometry(0.15, 0.15, 0.02, 16).translate(0, 0.12, 0), 0x3c5a30]]; for (const y of [-0.1, 0, 0.09]) l.push([at(new THREE.TorusGeometry(0.147 + y * 0.147, 0.005, 5, 26), 0, y, 0, PI / 2), 0x7c5e34]);
      for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.03 + (i % 5) * 0.024; l.push([feather(0.17 + (i % 4) * 0.035, 0.024).rotateZ(0.5 - (i % 5) * 0.12).rotateY(a).translate(Math.cos(a) * r, 0.12, Math.sin(a) * r), [0x5a9a4c, 0x7ab85a, 0x3f7a48, 0xd87a94][i % 4]]); }
      add(joints.chest, merge(l).scale(1, 1, 0.8).translate(0, up - 0.22, -0.36), plain);
      break;
    }
    case 'moon': {
      const g = group(joints.chest, 0, up + 0.12, -0.34, 0.025, 0), l: Part[] = [[plate((s) => {
        // Hai cung tròn lệch tâm cắt nhau ở hai mũi nhọn, mở lên trên
        const R = 0.46, r = 0.4, d = 0.14, y = (R * R - r * r + d * d) / (2 * d), a = Math.atan2(y, Math.sqrt(R * R - y * y)), c = Math.atan2(y - d, Math.sqrt(R * R - y * y)), n = 40;
        for (let i = 0; i <= n; i++) { const q = a - (i / n) * (PI + 2 * a); if (i) s.lineTo(Math.cos(q) * R, Math.sin(q) * R); else s.moveTo(Math.cos(q) * R, Math.sin(q) * R); }
        for (let i = 1; i < n; i++) { const q = -PI - c + (i / n) * (PI + 2 * c); s.lineTo(Math.cos(q) * r, d + Math.sin(q) * r); }
        s.closePath();
      }, 0.01), 0xffffff]];
      add(g, merge(l), glow);
      const c = group(joints.chest, 0, up + 0.12, -0.32, 0, 0.12); add(c, merge(ringOf(7, 0.56, (i) => [[plate((s) => { const r = i % 2 ? 0.02 : 0.032; for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.34 : r, a = (k / 8) * PI * 2; if (k) s.lineTo(Math.sin(a) * q, Math.cos(a) * q); else s.moveTo(0, q); } s.closePath(); }, 0.004), 0xffffff]])), glow);
      break;
    }
    case 'flags':
      for (const [i, x] of [-0.17, -0.07, 0.07, 0.17].entries()) {
        const s = Math.sign(x), g = group(joints.chest, x, up - 0.05, -0.2, 0.035, 0, i * 0.8), lean = -s * (Math.abs(x) > 0.1 ? 0.5 : 0.17), l: Part[] = [[rod(0.007, 0.86, 7).translate(0, 0.36, 0), 0x3a2a1c], [at(new THREE.ConeGeometry(0.016, 0.07, 6), 0, 0.82, 0), gold]];
        l.push([plate((q) => { q.moveTo(0, 0.76); q.bezierCurveTo(s * 0.1, 0.74, s * 0.2, 0.66, s * 0.32, 0.6); q.bezierCurveTo(s * 0.2, 0.52, s * 0.1, 0.46, 0, 0.4); q.closePath(); }, 0.003), accent], [plate((q) => { q.moveTo(s * 0.012, 0.7); q.lineTo(s * 0.2, 0.605); q.lineTo(s * 0.012, 0.47); q.closePath(); }, 0.007), plume]);
        add(g, merge(l).rotateX(-0.2).rotateZ(lean), plain);
      }
      break;
    case 'skulls':
      for (const s of ['R', 'L'] as const) {
        const k = s === 'R' ? -1 : 1, bone = 0xd8ceb0, l: Part[] = [[ball(0.092, 18, 14).scale(0.86, 0.92, 1), bone], [at(ball(0.052, 12, 9).scale(0.95, 0.72, 0.9), 0, -0.062, 0.05), bone], [at(ball(0.024, 10, 8), -0.031, -0.004, 0.071), 0x14100c], [at(ball(0.024, 10, 8), 0.031, -0.004, 0.071), 0x14100c], [at(new THREE.ConeGeometry(0.01, 0.026, 4), 0, -0.036, 0.088), 0x14100c]];
        for (let i = -3; i <= 3; i++) l.push([box(0.008, 0.02, 0.008).translate(i * 0.0105, -0.09, 0.09 - Math.abs(i) * 0.004), 0xf0e8d0]);
        for (const t of [-0.6, 0, 0.6]) l.push([taper([[0, 0.05, -0.03], [t * 0.09, 0.13, -0.05], [t * 0.17, 0.24, -0.03]], (q) => 0.015 * (1 - q) + 0.001, 10, 6), bone]);
        add(joints[`sh${s}`], merge(l).rotateY(k * 0.45).translate(k * 0.02, 0.085, 0.01), plain);
        add(joints[`sh${s}`], merge([[at(ball(0.009, 8, 6), -0.031, -0.004, 0.09), 0xffffff], [at(ball(0.009, 8, 6), 0.031, -0.004, 0.09), 0xffffff]]).rotateY(k * 0.45).translate(k * 0.02, 0.085, 0.01), glow);
      }
      break;
    case 'ice': {
      const l: Part[] = []; for (let k = -3; k <= 3; k++) l.push([crystal(0.17 - Math.abs(k) * 0.024, 0.012).rotateX(-0.2).rotateZ(-k * 0.27).translate(k * 0.026, 0.085, 0.045 - Math.abs(k) * 0.02), 0xffffff]);
      head(l, glow);
      for (const s of ['R', 'L'] as const) { const k = s === 'R' ? -1 : 1; add(joints[`sh${s}`], merge([0, 1, 2, 3].map((i): Part => [crystal(0.24 - i * 0.04, 0.022).rotateX((i - 1.5) * 0.3).rotateZ(-k * (0.25 + i * 0.26)).translate(k * 0.02, 0.04, (i - 1.5) * 0.02), 0xffffff])), glow); }
      const g = group(joints.chest, 0, up, -0.36, 0, 0.18); add(g, merge(ringOf(8, 0.5, (i) => [[crystal(i % 2 ? 0.16 : 0.24, 0.022), 0xffffff]])), glow);
      break;
    }
    case 'flame': {
      const tongue = (h: number, w: number): THREE.BufferGeometry => plate((s) => { s.moveTo(-w * 0.4, 0); s.bezierCurveTo(-w * 1.2, h * 0.3, -w * 0.1, h * 0.55, -w * 0.35, h); s.bezierCurveTo(w * 0.5, h * 0.75, w * 1.1, h * 0.35, w * 0.4, 0); s.closePath(); }, 0.01), l: Part[] = [];
      for (let k = -3; k <= 3; k++) l.push([tongue(0.2 - Math.abs(k) * 0.022, 0.03).rotateX(-0.15).rotateZ(-k * 0.26).translate(k * 0.03, 0.08, 0.035 - Math.abs(k) * 0.016), 0xffffff]);
      head(l, glow);
      const g = group(joints.chest, 0, up + 0.02, -0.33, 0.03, 0); add(g, merge(Array.from({ length: 11 }, (_, i): Part => { const k = i - 5; return [tongue(0.42 - Math.abs(k) * 0.025, 0.05).translate(0, 0.26, 0).rotateZ(-k * 0.33), 0xffffff]; })), glow);
      break;
    }
    case 'drums': {
      const g = group(joints.chest, 0, up + 0.05, -0.4, 0, 0.14), l: Part[] = [[new THREE.TorusGeometry(0.52, 0.012, 7, 60), gold]];
      l.push(...ringOf(8, 0.52, (i) => [[at(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 18), 0, 0, 0, PI / 2), i % 2 ? 0x7a2a1c : 0x3a2c6a], [at(new THREE.TorusGeometry(0.086, 0.009, 6, 22), 0, 0, 0.045), gold], [at(new THREE.TorusGeometry(0.086, 0.009, 6, 22), 0, 0, -0.045), gold]]));
      add(g, merge(l), metal); add(g, merge(ringOf(8, 0.52, () => [[at(new THREE.CylinderGeometry(0.05, 0.05, 0.102, 14), 0, 0, 0, PI / 2), 0xffffff]])), glow);
      break;
    }
    case 'halo': {
      // Vầng hào quang nứt, thiếu vài mảnh
      const g = group(joints.chest, 0, hy + up * 0.9 + 0.16, -0.3, 0, 0.09), l: Part[] = []; for (const [a, w] of [[0.1, 1.35], [1.65, 0.8], [2.7, 1.5], [4.5, 1.25]]) l.push([new THREE.TorusGeometry(0.44, 0.014, 6, 26, w).rotateZ(a), 0xffffff], [new THREE.TorusGeometry(0.35, 0.006, 5, 22, w * 0.8).rotateZ(a + 0.1), 0xffffff]);
      l.push(...ringOf(12, 0.5, (i) => (i % 5 === 3 ? [] : [[feather(i % 2 ? 0.14 : 0.24, 0.02), 0xffffff]] as Part[])));
      add(g, merge(l), glow);
      break;
    }
    case 'swords': {
      const g = group(joints.chest, 0, up + 0.02, -0.36, 0.02, 0), l: Part[] = [], e: Part[] = [];
      for (let i = 0; i < 9; i++) { const a = -(i - 4) * 0.36, put = (q: THREE.BufferGeometry): THREE.BufferGeometry => q.translate(0, 0.3, 0).rotateZ(a); l.push([put(plate((s) => { s.moveTo(-0.019, 0); s.lineTo(0.019, 0); s.lineTo(0.014, 0.46); s.lineTo(0, 0.54); s.lineTo(-0.014, 0.46); s.closePath(); }, 0.006)), 0x4a4650], [put(box(0.1, 0.016, 0.018)), gold], [put(rod(0.009, 0.11, 7).translate(0, -0.06, 0)), 0x2a1a1a]); e.push([put(box(0.006, 0.42, 0.014).translate(0, 0.23, 0)), 0xffffff]); }
      add(g, merge(l), metal); add(g, merge(e), glow);
      break;
    }
    case 'lamp': {
      const g = group(joints.hips, wx + 0.06, wy * 0.5, 0.05, 0.14, 0); add(g, merge([[rod(0.003, 0.12, 5).translate(0, -0.06, 0), 0x2a2420], [new THREE.CylinderGeometry(0.02, 0.055, 0.03, 6).translate(0, -0.13, 0), gold], [new THREE.CylinderGeometry(0.05, 0.04, 0.02, 6).translate(0, -0.265, 0), gold], ...Array.from({ length: 6 }, (_, i): Part => [rod(0.0035, 0.12, 5).translate(0.046, -0.2, 0).rotateY((i / 6) * PI * 2), gold])]), metal); add(g, merge([[at(ball(0.034, 12, 10).scale(1, 1.3, 1), 0, -0.2, 0), 0xffffff]]), glow);
      break;
    }
    case 'sun': {
      const l: Part[] = [[at(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 26), 0, 0.2, 0.0, PI / 2), gold], [at(new THREE.TorusGeometry(0.1, 0.011, 7, 34, PI * 1.1), 0, 0.06, 0.03, -0.75, 0, -PI * 0.05), gold]]; for (let i = 0; i < 16; i++) l.push([new THREE.ConeGeometry(0.009, i % 2 ? 0.04 : 0.075, 4).translate(0, i % 2 ? 0.085 : 0.1, 0).rotateZ((i / 16) * PI * 2).translate(0, 0.2, 0), gold]);
      for (const s of [-1, 1]) l.push([taper([[s * 0.05, 0.1, 0.03], [s * 0.13, 0.13, 0.01], [s * 0.17, 0.22, -0.01], [s * 0.13, 0.3, -0.01]], (t) => 0.013 * (1 - t) + 0.001, 14, 7), gold]);
      head(l, metal); head([[at(ball(0.03, 12, 10).scale(1, 1, 0.5), 0, 0.2, 0.008), 0xffffff]], glow);
      break;
    }
    case 'mian': {
      // Mũ miện: tấm phẳng, hai hàng rèm ngọc trước và sau
      const l: Part[] = [[box(0.2, 0.014, 0.4).rotateX(0.1).translate(0, 0.21, -0.01), 0x14181a], [box(0.21, 0.006, 0.41).rotateX(0.1).translate(0, 0.2, -0.01), gold], [new THREE.CylinderGeometry(0.075, 0.09, 0.09, 18).translate(0, 0.15, -0.01), 0x1c2224], [at(new THREE.TorusGeometry(0.09, 0.006, 6, 28), 0, 0.11, -0.01, PI / 2), gold]];
      for (const [z, y] of [[0.185, 0.188], [-0.205, 0.226]]) for (let i = 0; i < 7; i++) for (let k = 0; k < 6; k++) l.push([at(ball(0.0062, 7, 5), -0.084 + i * 0.028, y - 0.012 - k * 0.0165, z), k === 5 ? gold : accent]);
      head(l, metal);
      break;
    }
  }
  return movers;
}
