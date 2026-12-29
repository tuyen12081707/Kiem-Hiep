import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { TOUCH } from '../engine/device';
import { FACE_KEYS, type FaceKey } from './Avatar';
import { JOINTS, type JointName } from './clips';

/** Dàn nhân vật tải thêm ngày 26/12/2026: chỉ nạp khi có người dùng tới (ensureModel). */
export const CAST_MODELS = ['ready_coat', 'ready_samurai', 'ready_boxer', 'ready_wizard', 'ready_hanbok', 'ready_hanfu', 'ready_musha', 'ready_fox', 'ready_dragon', 'ready_healer', 'ready_kimono', 'ready_elder', 'ready_elf', 'ready_sorceress', 'ready_lich', 'ready_ghost', 'ready_reaper', 'ready_mongol', 'ready_demon', 'ready_ronin'] as const;
export type CastId = (typeof CAST_MODELS)[number];
const LADIES: readonly ModelId[] = ['ready_f', 'ready_hanfu', 'ready_musha', 'ready_fox', 'ready_dragon', 'ready_healer', 'ready_kimono', 'ready_elf', 'ready_sorceress', 'ready_ghost', 'ready_reaper', 'ready_demon'];
export type ModelId = CastId | 'ready_bandit' | 'ready_archer' | 'ready_assassin' | 'ready_palm' | 'ready_m' | 'ready_f' | 'hero_m' | 'hero_f' | 'bandit' | 'archer' | 'assassin' | 'palm' | 'lord';
export type Region = 'whole' | 'skin' | 'eye' | 'hair' | 'robe' | 'robe2' | 'inner' | 'trim' | 'leather' | 'sole' | 'straw' | 'straw2' | 'metal' | 'gem' | 'horn';
type P2 = [number, number];
type V3 = [number, number, number];
/** Mốc trên khuôn mặt theo UV, Blender đo bằng raycast. */
export interface FaceMarks { lidUp: P2[]; lidLo: P2[]; eye: P2; lipUp: P2[]; lipLo: P2[]; lipMid: P2[]; brow: P2[]; cheek: P2; forehead: P2; chin: P2; nose: P2; philtrum: P2; hairline: P2[]; perMeter: P2; mouthZ: number }
export interface Piece { part: string; region: Region; count: number; position: Float32Array; normal: Float32Array; uv: Float32Array; ao: Float32Array; skinIndex: Uint8Array; skinWeight: Float32Array; index: Uint32Array; morphs: Partial<Record<FaceKey, Float32Array>> }
export interface CharacterModel {
  pieces: Piece[];
  /** Vị trí khớp trong tư thế gốc (hệ trục game). */
  bind: Record<JointName, THREE.Vector3>;
  /** Ma trận đưa đỉnh từ không gian lưới về không gian từng xương. */
  inverses: THREE.Matrix4[];
  /** Vị trí khớp con so với khớp cha khi xương thẳng hàng với bộ tư thế trong clips.ts. */
  local: Record<JointName, THREE.Vector3>;
  hipY: number; thigh: number; shin: number;
  /** Mũi và gót đế giày trong hệ của cổ chân. */ sole: Record<'R' | 'L', { toe: THREE.Vector3; heel: THREE.Vector3 }>;
  grip: Record<'R' | 'L', THREE.Vector3>;
  face: FaceMarks | null;
  /** Nửa bề ngang, trước, sau và độ cao so với hông của thắt lưng. */
  waist: [number, number, number, number];
  headY: number; top: number;
  /** Mẫu làm sẵn: một lưới liền có texture riêng và hai xương phụ cho ống tay. */
  ready: { map: THREE.Texture; normalMap: THREE.Texture | null; roughnessMap: THREE.Texture | null; /** Hướng ống tay rủ trong hệ cẳng tay, lúc chưa xoay. */ hang: Record<'R' | 'L', THREE.Vector3>; /** Chỗ cài quan trên búi tóc, null là đầu đã có mũ, sừng hoặc tai. */ crown: THREE.Vector3 | null; /** Độ sáng gốc của phần viền, để nhuộm màu khác vẫn giữ đậm nhạt. */ tone: number } | null;
}
export const SLEEVES = ['slR', 'slL'] as const;
/** Nhân vật người chơi (tự dựng hoặc mẫu làm sẵn), mỗi người có lưới riêng. */
export const isHero = (id: ModelId): boolean => id.startsWith('hero') || id === 'ready_m' || id === 'ready_f';
const IDS: ModelId[] = ['ready_m', 'ready_f', 'ready_bandit', 'ready_archer', 'ready_assassin', 'ready_palm'];
const PARENT: Record<JointName, JointName | null> = { body: null, hips: 'body', spine: 'hips', chest: 'spine', head: 'chest', shR: 'chest', elR: 'shR', haR: 'elR', shL: 'chest', elL: 'shL', haL: 'elL', thR: 'hips', knR: 'thR', ftR: 'knR', thL: 'hips', knL: 'thL', ftL: 'knL' };
const MODELS = new Map<ModelId, CharacterModel>();
const DOWN = new THREE.Vector3(0, -1, 0);

const floats = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, n: number): Float32Array => {
  const out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = a.getComponent(i, k);
  return out;
};

/** Đi qua Vite nên tên tệp có mã băm: trình duyệt lưu đệm lâu dài mà không bao giờ dùng nhầm bản cũ. */
const URLS = import.meta.glob<string>('../assets/models/*.glb', { query: '?url', import: 'default', eager: true });
/** Thắt eo cho nhân vật chính: bóp thân áo quanh đai, vai và cánh tay giữ nguyên. Trả về phần giữ lại theo bề ngang và bề dày. */
const CINCH = { wide: 0.17, deep: 0.24, above: 0.2, below: 0.11 } as const;
const ARM = (['shR', 'elR', 'haR', 'shL', 'elL', 'haL'] as const).map((j) => JOINTS.indexOf(j));
function cinch(pos: Float32Array, si: Uint8Array, sw: Float32Array, waistY: number): void {
  for (let i = 0; i < pos.length / 3; i++) {
    let arm = 0;
    for (let k = 0; k < 4; k++) if (ARM.includes(si[i * 4 + k])) arm += sw[i * 4 + k];
    const d = pos[i * 3 + 1] - waistY, g = Math.exp(-((d / (d > 0 ? CINCH.above : CINCH.below)) ** 2)) * (1 - Math.min(1, arm));
    pos[i * 3] *= 1 - CINCH.wide * g;
    pos[i * 3 + 2] *= 1 - CINCH.deep * g;
  }
}
/** Điện thoại: bớt tam giác ngay lúc nạp. Chỉ rút gọn chỉ mục nên xương, hình thái khuôn mặt và UV giữ nguyên. */
function lighten(index: Uint32Array, pos: Float32Array, region: Region, hero: boolean): Uint32Array {
  if (!TOUCH || index.length < 1500 || region === 'eye') return index;
  const keep = region === 'whole' ? (hero ? 0.6 : 0.35) : hero ? (region === 'skin' ? 0.5 : 0.3) : 0.2;
  return MeshoptSimplifier.simplify(index, pos, 3, Math.floor((index.length * keep) / 3) * 3, hero ? 0.01 : 0.02)[0];
}
async function load(loader: GLTFLoader, id: ModelId): Promise<void> {
  const gltf = await loader.loadAsync(URLS[`../assets/models/${id}.glb`]);
  const meta = JSON.parse((gltf.scene.userData as { rig: string }).rig) as { joints: Record<JointName, V3>; tip: Record<'R' | 'L', V3>; grip: Record<'R' | 'L', V3>; face: FaceMarks | null; waist: [number, number, number, number]; headC: V3; top: number; crown?: V3 | null; tone?: number };
  const bind = Object.fromEntries(JOINTS.map((j) => [j, new THREE.Vector3(...meta.joints[j])])) as Record<JointName, THREE.Vector3>;
  const rot = Object.fromEntries(JOINTS.map((j) => [j, new THREE.Quaternion()])) as Record<JointName, THREE.Quaternion>;
  const aim = (j: JointName, to: THREE.Vector3): void => { rot[j].setFromUnitVectors(DOWN, to.clone().sub(bind[j]).normalize()); };
  for (const s of ['R', 'L'] as const) {
    aim(`sh${s}`, bind[`el${s}`]); aim(`el${s}`, bind[`ha${s}`]); aim(`ha${s}`, new THREE.Vector3(...meta.tip[s]));
    aim(`th${s}`, bind[`kn${s}`]); aim(`kn${s}`, bind[`ft${s}`]);
    rot[`ft${s}`].setFromAxisAngle(new THREE.Vector3(0, 1, 0), (s === 'R' ? -1 : 1) * 0.13);
  }
  const one = new THREE.Vector3(1, 1, 1), inverses = JOINTS.map((j) => new THREE.Matrix4().compose(bind[j], rot[j], one).invert());
  const isReady = id.startsWith('ready'), names: string[] = isReady ? [...JOINTS, ...SLEEVES] : [...JOINTS];
  if (isReady) for (const s of ['R', 'L'] as const) inverses.push(inverses[JOINTS.indexOf(`el${s}`)].clone());
  let ready: CharacterModel['ready'] = null;
  const local = Object.fromEntries(JOINTS.map((j) => {
    const p = PARENT[j];
    return [j, p ? bind[j].clone().sub(bind[p]).applyQuaternion(rot[p].clone().invert()) : bind[j].clone()];
  })) as Record<JointName, THREE.Vector3>;
  const thigh = local.knR.length(), shin = local.ftR.length(), hipY = -local.thR.y + thigh + shin + bind.ftR.y;
  const pieces: Piece[] = [], hero = id.startsWith('hero'), [wx, wf, wb, wy] = meta.waist, waist: CharacterModel['waist'] = hero ? [wx * (1 - CINCH.wide), wf * (1 - CINCH.deep), wb * (1 - CINCH.deep), wy] : meta.waist;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const [part, region] = String(m.userData.name ?? m.name).split('|') as [string, Region];
    const g = m.geometry, at = g.attributes, n = at.position.count, remap = m.skeleton.bones.map((b) => names.indexOf(b.name));
    const si = new Uint8Array(n * 4), sw = floats(at.skinWeight as THREE.BufferAttribute, 4);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = Math.max(0, remap[(at.skinIndex as THREE.BufferAttribute).getComponent(i, k)] ?? 0); sum += sw[i * 4 + k]; }
      for (let k = 0; k < 4; k++) sw[i * 4 + k] /= sum || 1;
    }
    if (isReady) {
      const src = m.material as THREE.MeshStandardMaterial, hang = (s: 'R' | 'L'): THREE.Vector3 => { const d = DOWN.clone().applyQuaternion(rot[`el${s}`].clone().invert()); d.y = 0; return d.normalize(); };
      for (const t of [src.map, src.normalMap, src.roughnessMap]) if (t) t.anisotropy = 4;
      ready = { map: src.map as THREE.Texture, normalMap: src.normalMap, roughnessMap: src.roughnessMap, hang: { R: hang('R'), L: hang('L') }, crown: meta.crown === null ? null : new THREE.Vector3(...(meta.crown ?? meta.headC)), tone: meta.tone ?? 0.4 };
    }
    const col = floats(at.color as THREE.BufferAttribute, 1), morphs: Piece['morphs'] = {}, dict = m.morphTargetDictionary ?? {};
    // Lưới nén lượng tử hóa: đưa đỉnh về mét bằng ma trận của node
    const pos = floats(at.position as THREE.BufferAttribute, 3), nor = floats(at.normal as THREE.BufferAttribute, 3);
    if (hero && part === 'base') cinch(pos, si, sw, bind.hips.y + meta.waist[3]);
    const deltas = g.morphAttributes.position ?? [];
    for (const k of FACE_KEYS) if (deltas[dict[k]]) { const d = floats(deltas[dict[k]] as THREE.BufferAttribute, 3); if (!g.morphTargetsRelative) for (let i = 0; i < d.length; i++) d[i] -= pos[i]; morphs[k] = d; }
    pieces.push({ part, region, count: n, position: pos, normal: nor, uv: at.uv ? floats(at.uv as THREE.BufferAttribute, 2) : new Float32Array(n * 2), ao: col, skinIndex: si, skinWeight: sw, index: lighten(Uint32Array.from((g.index as THREE.BufferAttribute).array), pos, region, isHero(id) || (CAST_MODELS as readonly string[]).includes(id)), morphs });
  });
  const grip = Object.fromEntries((['R', 'L'] as const).map((s) => [s, new THREE.Vector3(...meta.grip[s]).sub(bind[`ha${s}`]).applyQuaternion(rot[`ha${s}`].clone().invert())])) as Record<'R' | 'L', THREE.Vector3>;
  const sole = Object.fromEntries((['R', 'L'] as const).map((s) => {
    const j = JOINTS.indexOf(`ft${s}`), o = bind[`ft${s}`], pts: [number, number][] = [];
    for (const p of pieces) for (let i = 0; i < p.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (p.skinIndex[i * 4 + k] === j) w += p.skinWeight[i * 4 + k]; if (w > 0.6) pts.push([p.position[i * 3 + 1], p.position[i * 3 + 2]]); }
    const low = pts.length ? Math.min(...pts.map((p) => p[0])) : 0, flat = pts.filter((p) => p[0] < low + 0.025).map((p) => p[1]), z1 = flat.length ? Math.max(...flat) : o.z + 0.16, z0 = flat.length ? Math.min(...flat) : o.z - 0.07;
    return [s, { toe: new THREE.Vector3(o.x, low, z1).applyMatrix4(inverses[j]), heel: new THREE.Vector3(o.x, low, z0).applyMatrix4(inverses[j]) }];
  })) as CharacterModel['sole'];
  MODELS.set(id, { pieces, bind, inverses, local, hipY, thigh, shin, sole, grip, face: meta.face, waist, headY: meta.headC[1], top: meta.top, ready });
}
/** Nạp mọi nhân vật trước khi vào game, nhờ vậy CharacterRig dựng đồng bộ như trước. */
export async function loadCharacterModels(onProgress: (k: number) => void = () => {}, ids: ModelId[] = IDS): Promise<void> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (TOUCH) await MeshoptSimplifier.ready;
  let done = 0;
  await Promise.all(ids.map((id) => load(loader, id).then(() => onProgress(++done / ids.length))));
}
export const hasModel = (id: ModelId): boolean => MODELS.has(id);
const COMING = new Map<ModelId, Promise<boolean>>();
/** Nạp thêm một mẫu ngoài sáu mẫu có sẵn. Không bao giờ ném lỗi: trả về false nếu tải hỏng, lần gọi sau thử lại. */
export function ensureModel(id: ModelId): Promise<boolean> {
  if (MODELS.has(id)) return Promise.resolve(true);
  let p = COMING.get(id);
  if (!p) {
    p = loadCharacterModels(undefined, [id]).then(() => true, (e: unknown) => { console.warn('Chưa tải được mẫu nhân vật', id, e); return false; }).finally(() => COMING.delete(id));
    COMING.set(id, p);
  }
  return p;
}
/** Chờ các mẫu đang tải về hết, tối đa ms: mạng chậm thì vào chơi trước, mẫu về sau tự thay. */
export async function modelsSettled(ms = 8000): Promise<void> {
  if (!COMING.size) return;
  let t = 0;
  await Promise.race([Promise.all(COMING.values()), new Promise((ok) => { t = window.setTimeout(ok, ms); })]);
  clearTimeout(t);
}
/** Mẫu chưa về thì đưa tạm mẫu nam hoặc nữ có sẵn. */
export function characterModel(id: ModelId): CharacterModel {
  const m = MODELS.get(id) ?? MODELS.get(LADIES.includes(id) ? 'ready_f' : 'ready_m');
  if (!m) throw new Error(`Chưa nạp mô hình nhân vật ${id}`);
  return m;
}
export { PARENT as JOINT_PARENT };
