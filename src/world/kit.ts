import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { makeRng, TAU } from '../core/math';
import { TOUCH } from '../engine/device';
import { pbr } from '../engine/materials';
import { instanced, type Placement } from './props';

/** Bộ cảnh dựng bằng Blender (`tools/map/build_kit.py`). Lưới dùng chung cho mọi khu, vật liệu gắn theo tông màu của từng khu. */
export type PieceId = 'hall' | 'pagoda' | 'gate' | 'pavilion' | 'bridge' | 'railseg' | 'house' | 'tower' | 'rampart' | 'fort' | 'boat' | 'tent' | 'isle' | 'rock_a' | 'rock_b' | 'peak_a' | 'peak_b' | 'peak_c' | 'peak_far' | 'tree_a' | 'tree_b' | 'tree_c' | 'pine_a' | 'pine_b' | 'willow' | 'bamboo_a' | 'bamboo_b' | 'bush' | 'fern';
type Skin = 'paint' | 'paper' | 'roof' | 'gold' | 'stone' | 'cliff' | 'bark' | 'turf' | 'leaf' | 'needle' | 'blade';
interface Part { skin: Skin; geo: THREE.BufferGeometry; /** Bản ít mặt cho vật ở xa. */ far: THREE.BufferGeometry }
const FILES = import.meta.glob('../assets/scene/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const KIT = new Map<string, Part[]>();
/** Những công trình nhiều chi tiết, cần bản rút gọn. */
const HEAVY = new Set(['hall', 'pagoda', 'gate', 'pavilion', 'fort', 'house', 'peak_a', 'peak_b', 'peak_c']);

function lighter(geo: THREE.BufferGeometry, ratio: number, error: number): THREE.BufferGeometry {
  const pos = geo.attributes.position, src = geo.index;
  if (!src) return geo;
  const flat = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { flat[i * 3] = pos.getX(i); flat[i * 3 + 1] = pos.getY(i); flat[i * 3 + 2] = pos.getZ(i); }
  const [idx] = MeshoptSimplifier.simplify(new Uint32Array(src.array), flat, 3, Math.floor((src.count * ratio) / 3) * 3, error, ['Prune']), g = new THREE.BufferGeometry();
  for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
export async function loadScenery(onProgress: (k: number) => void = () => {}): Promise<void> {
  if (KIT.size) return;
  await MeshoptSimplifier.ready;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), all = Object.entries(FILES);
  let n = 0;
  await Promise.all(all.map(async ([path, url]) => {
    const name = path.replace(/.*\/|\.glb/g, ''), g = await loader.loadAsync(url), parts: Part[] = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      // Mẫu dựng từ nhiều mảnh rời nên phải cho phép bỏ mảnh vụn ('Prune'), không thì tháp vẫn còn nguyên 60 nghìn tam giác
      const far = HEAVY.has(name) ? (TOUCH ? lighter(geo, 0.08, 0.05) : lighter(geo, 0.16, 0.03)) : geo;
      if (TOUCH && HEAVY.has(name)) geo = lighter(geo, 0.3, 0.02);
      else if (TOUCH && name.startsWith('bamboo') && (m.material as THREE.Material).name === 'bark') geo = lighter(geo, 0.22, 0.03);
      // Lưới dùng chung cho nhiều khu: dọn khu cũ không được xóa
      geo.userData.keep = far.userData.keep = true;
      geo.computeBoundingSphere(); far.computeBoundingSphere();
      parts.push({ skin: (m.material as THREE.Material).name as Skin, geo, far });
    });
    KIT.set(name, parts); onProgress(++n / all.length);
  }));
}
export const hasKit = (): boolean => KIT.size > 0;

// ───────────── Lá: vẽ bằng số vào texture nhỏ ─────────────
type Leafage = 'leaf' | 'bloom' | 'needle' | 'blade';
const SIZE = 128;
const sheets = new Map<Leafage, THREE.DataTexture>();
/** Mỗi mức thu nhỏ nâng lại độ phủ, nếu không tán lá ở xa sẽ thưa dần rồi mất. */
function pyramid(base: Float32Array): THREE.DataTexture {
  const mips: { data: Uint8Array; width: number; height: number }[] = [], bytes = (a: Float32Array, k: number): Uint8Array => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i += 4) { o[i] = a[i] * 255; o[i + 1] = a[i + 1] * 255; o[i + 2] = a[i + 2] * 255; o[i + 3] = Math.min(1, a[i + 3] * k) * 255; } return o; };
  const cover = (a: Float32Array, k: number): number => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * k > 0.45) n++; return n / (a.length / 4); }, want = cover(base, 1);
  let cur = base, s = SIZE;
  mips.push({ data: bytes(cur, 1), width: s, height: s });
  while (s > 1) {
    const h = s / 2, next = new Float32Array(h * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 4; c++) { let v = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v += cur[((y * 2 + dy) * s + x * 2 + dx) * 4 + c]; next[(y * h + x) * 4 + c] = v / 4; }
    let lo = 0.5, hi = 8; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (cover(next, m) < want) lo = m; else hi = m; }
    cur = next; s = h; mips.push({ data: bytes(cur, hi), width: s, height: s });
  }
  const t = new THREE.DataTexture(mips[0].data as Uint8Array<ArrayBuffer>, SIZE, SIZE, THREE.RGBAFormat);
  t.mipmaps = mips as unknown as THREE.DataTexture['mipmaps']; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = TOUCH ? 1 : 4; t.needsUpdate = true; t.userData.keep = true;
  return t;
}
function sheet(kind: Leafage): THREE.DataTexture {
  const old = sheets.get(kind); if (old) return old;
  const px = new Float32Array(SIZE * SIZE * 4), rng = makeRng(kind.length * 31 + 5);
  for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 0.72; }
  /** Một phiến lá hoặc cánh hoa: tâm, hướng, nửa dài, nửa rộng. */
  const petal = (cx: number, cy: number, a: number, l: number, w: number, tone: number, tip: number): void => {
    const c = Math.cos(a), s = Math.sin(a), R = Math.ceil(l + 2);
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(SIZE, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(SIZE, cx + R); x++) {
      const u = ((x - cx) * c + (y - cy) * s) / l, v = ((x - cx) * -s + (y - cy) * c) / w; if (Math.abs(u) > 1) continue;
      const half = (1 - Math.abs(u) ** tip) ** 0.75, d = Math.abs(v) / Math.max(0.02, half); if (d > 1) continue;
      const i = (y * SIZE + x) * 4, k = Math.min(1, tone * (0.84 + 0.16 * (1 - d)) * (Math.abs(v) < 0.12 ? 1.08 : 1)); px[i] = px[i + 1] = px[i + 2] = k; px[i + 3] = 1;
    }
  };
  const C = SIZE / 2;
  if (kind === 'leaf') for (let i = 0; i < 74; i++) { const a = rng() * TAU, r = Math.sqrt(rng()) * 50; petal(C + Math.cos(a) * r, C + Math.sin(a) * r, a + (rng() - 0.5) * 1.8, 8 + rng() * 5, 4 + rng() * 2, 0.6 + rng() * 0.4, 1.9); }
  if (kind === 'bloom') for (let i = 0; i < 34; i++) { const a = rng() * TAU, r = Math.sqrt(rng()) * 50, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r, t = 0.78 + rng() * 0.22, q = rng() * TAU, s = 5 + rng() * 2.4; for (let j = 0; j < 5; j++) { const b = q + (j / 5) * TAU; petal(x + Math.cos(b) * s * 0.85, y + Math.sin(b) * s * 0.85, b, s, s * 0.72, t, 2.6); } petal(x, y, 0, 1.8, 1.8, 0.6, 2); }
  if (kind === 'needle') for (let i = 0; i < 250; i++) { const a = rng() * TAU, r = rng() * 30, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r, b = a + (rng() - 0.5) * 1.1; petal(x + Math.cos(b) * 12, y + Math.sin(b) * 12, b, 15 + rng() * 7, 1.1, 0.55 + rng() * 0.45, 3); }
  // Lá dài rủ: gốc ở mép trên của tấm
  if (kind === 'blade') for (let i = 0; i < 30; i++) { const f = rng(), y = SIZE - 10 - f * 84, x = C + (rng() - 0.5) * 20, a = -Math.PI / 2 + (rng() - 0.5) * 1.7, l = 15 + rng() * 11; petal(x + Math.cos(a) * l, y + Math.sin(a) * l, a, l, 3 + rng() * 1.2, 0.6 + rng() * 0.4, 1.6); }
  const t = pyramid(px); sheets.set(kind, t); return t;
}

/** Tông màu của một khu. Không ghi thì lấy tông sáng của tiên môn. */
export interface Paint {
  roof?: number; stone?: number; /** Nhân vào mọi màu sơn. */ paint?: number; paper?: number; paperGlow?: number; gold?: number; cliff?: number; moss?: number; /** Tuyết, cát hoặc tro phủ mặt trên. */ cap?: number; turf?: number; bark?: number; needle?: number; blade?: number;
}
/** Phần chắn người đi của từng công trình ở kích thước 1, đo trên lưới ở dải cao 0,25 đến 1,9 m, mặt trước là +z: [x, z, bán kính] hoặc [x, z, nửa rộng, nửa sâu]. */
export const BODY: Partial<Record<PieceId, readonly (readonly number[])[]>> = {
  pagoda: [[0, 0, 7.45], [0, 8.4, 2.3, 1.6]], pavilion: [[0, 0, 4.1], [0, 4.2, 1.45, 0.85]], house: [[0, 0.05, 4.75, 3.75], [0, 4.2, 1.25, 0.6]], hall: [[0, 0.25, 17.2, 12.5], [0, 13.7, 4.7, 1.1]],
  tower: [[0, 0, 2.15, 2.15], [2.4, 1.1, 0.5, 0.6]], gate: [-6.35, -2.95, 2.95, 6.35].map((x) => [x, 0, 0.7, 1.35]), fort: [[-4.6, 0, 2.1, 2.7], [4.6, 0, 2.1, 2.7]],
};
/** Bậc cửa vươn ra trước tâm công trình bao xa. */
export const FRONT: Partial<Record<PieceId, number>> = { pagoda: 10, pavilion: 5.5, house: 5, hall: 14.8, tower: 2.2 };
const SOFT = new Set<Skin>(['leaf', 'needle', 'blade', 'turf']), profiles = new Map<PieceId, Float32Array>(), BIN = 0.5;
/** Bán kính phần cứng của một mẫu (thân cây, đá, vách) giữa hai độ cao, ở kích thước 1. Cây mọc dưới sườn thì ngang vai người đi là khúc thân ở trên cao, có khi nghiêng ra xa gốc cả mét. */
export function girth(id: PieceId, y0: number, y1: number): number {
  const parts = KIT.get(id); if (!parts) return 0;
  let p = profiles.get(id);
  if (!p) {
    p = new Float32Array(80);
    for (const { skin, geo } of parts) {
      if (SOFT.has(skin) || !geo.index) continue; const P = geo.attributes.position, I = geo.index;
      for (let i = 0; i < I.count; i += 3) { let lo = 1e9, hi = -1e9, r = 0; for (let c = 0; c < 3; c++) { const v = I.getX(i + c), y = P.getY(v); lo = Math.min(lo, y); hi = Math.max(hi, y); r = Math.max(r, Math.hypot(P.getX(v), P.getZ(v))); } for (let q = Math.max(0, Math.floor(lo / BIN)); q <= Math.min(79, Math.floor(hi / BIN)); q++) if (r > p[q]) p[q] = r; }
    }
    profiles.set(id, p);
  }
  let r = 0; for (let q = Math.max(0, Math.floor(y0 / BIN)); q <= Math.min(79, Math.floor(y1 / BIN)); q++) r = Math.max(r, p[q]);
  return r;
}
const TREES = new Set<string>(['tree_a', 'tree_b', 'tree_c', 'pine_a', 'pine_b', 'willow', 'bamboo_a', 'bamboo_b', 'bush', 'fern']);
export interface PutOptions { cast?: boolean; far?: boolean; /** Tán lá là hoa. */ bloom?: boolean }
/** Đặt các mẫu của bộ cảnh vào một khu. Rải rộng thì tự chia ô để phần khuất sau lưng khỏi phải vẽ. */
export class Scenery {
  private readonly mats = new Map<string, THREE.Material>();
  constructor(readonly group: THREE.Object3D, private readonly paint: Paint = {}) {}

  private skin(k: Skin, bloom: boolean): THREE.Material {
    const key = k + (bloom ? '*' : ''), old = this.mats.get(key); if (old) return old;
    const p = this.paint, moss = p.moss ?? 0.35, cap = p.cap, tone = { vertexColors: true }, card = (kind: Leafage): THREE.Material => pbr({ ...tone, color: 0xffffff, map: sheet(kind), alphaTest: 0.45, alphaToCoverage: !TOUCH, roughness: 0.9, side: THREE.DoubleSide }, { translucent: 0.45, wind: 'sway', nearFade: 'cut' });
    const m = ((): THREE.Material => {
      switch (k) {
        case 'paint': return pbr({ ...tone, color: p.paint ?? 0xffffff, roughness: 0.62 }, { surface: 'plain', nearFade: 'cut' });
        case 'paper': return pbr({ color: 0x3a2412, roughness: 1, emissive: p.paper ?? 0xffa850, emissiveIntensity: p.paperGlow ?? 0.85 }, { nearFade: 'cut' });
        case 'roof': return pbr({ ...tone, color: p.roof ?? 0x4a9cb0, roughness: 0.45, side: THREE.DoubleSide }, { surface: 'roof', moss: cap === undefined ? moss * 0.35 : 1, cap, nearFade: 'cut' });
        case 'gold': return pbr({ color: p.gold ?? 0xffc860, roughness: 0.3, metalness: 0.85, emissive: p.gold ?? 0x6a4410, emissiveIntensity: 0.22 }, { nearFade: 'cut' });
        case 'stone': return pbr({ ...tone, color: p.stone ?? 0xffffff, roughness: 0.72 }, { surface: 'rock', moss: cap === undefined ? moss * 0.5 : 0.9, cap, nearFade: 'cut' });
        case 'cliff': return pbr({ ...tone, color: p.cliff ?? 0xb4aa98, roughness: 1 }, { surface: 'cliff', moss: cap === undefined ? moss * 1.6 : 1, cap, nearFade: 'cut' });
        case 'bark': return pbr({ ...tone, color: p.bark ?? 0xffffff, roughness: 0.9 }, { surface: 'plain', nearFade: 'cut' });
        case 'turf': return pbr({ color: p.turf ?? 0x6c8a40, roughness: 1 }, { surface: 'rock', moss: cap === undefined ? 0.4 : 1, cap });
        default: return card(k === 'leaf' && bloom ? 'bloom' : k);
      }
    })();
    this.mats.set(key, m); return m;
  }
  put(id: PieceId, list: Placement[], o: PutOptions = {}): void {
    const parts = KIT.get(id); if (!parts || !list.length) return;
    const cells = new Map<string, Placement[]>(), tree = TREES.has(id), size = list.length > 14 ? 42 : 1e6;
    for (const p of list) { const k = `${Math.round(p.x / size)},${Math.round(p.z / size)}`, c = cells.get(k); if (c) c.push(p); else cells.set(k, [p]); }
    for (const [, some] of cells) for (const p of parts) {
      // Màu riêng của từng cây chỉ áp vào lá, thân giữ nguyên
      const leafy = p.skin === 'leaf' || p.skin === 'needle' || p.skin === 'blade', m = instanced(o.far ? p.far : p.geo, this.skin(p.skin, !!o.bloom), tree && !leafy ? some.map(({ color: _, ...r }) => r) : some, { cast: o.cast ?? !o.far });
      if (leafy && m.castShadow) m.customDepthMaterial = new THREE.MeshDepthMaterial({ map: sheet(p.skin === 'leaf' && o.bloom ? 'bloom' : (p.skin as Leafage)), alphaTest: 0.45, side: THREE.DoubleSide });
      m.name = id; if (id === 'bridge') m.userData.walk = 'cầu';
      this.group.add(m);
    }
  }
}
/** Điểm cao nhất của một mẫu núi ở kích thước 1, để đặt đình lên đỉnh. */
export function summit(id: PieceId): THREE.Vector3 {
  const g = KIT.get(id)?.[0].geo, out = new THREE.Vector3(0, 1, 0); if (!g) return out;
  const p = g.attributes.position; let b = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) > p.getY(b)) b = i;
  return out.fromBufferAttribute(p, b);
}
/** Các mặt hướng lên trên của một mẫu, để trồng cây lên bậc đá. */
export function ledges(id: PieceId, count: number, rng: () => number, low = 0.3): THREE.Vector3[] {
  const g = KIT.get(id)?.[0].geo, out: THREE.Vector3[] = []; if (!g?.index) return out;
  const P = g.attributes.position, I = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < count * 60 && out.length < count; i++) {
    const f = Math.floor((rng() * I.count) / 3) * 3; a.fromBufferAttribute(P, I.getX(f)); b.fromBufferAttribute(P, I.getX(f + 1)); c.fromBufferAttribute(P, I.getX(f + 2));
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); a.add(b).add(c).divideScalar(3); if (n.y > 0.35 && a.y > low) out.push(a.clone());
  }
  return out;
}
